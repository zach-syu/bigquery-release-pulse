import time
import re
import os
import subprocess
import requests
import feedparser
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# Ensure backups folder exists
BACKUP_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'backups')
if not os.path.exists(BACKUP_DIR):
    os.makedirs(BACKUP_DIR)

# In-memory cache
cache = {
    "data": None,
    "last_updated": 0
}
CACHE_TIMEOUT = 300  # 5 minutes

def resolve_links(html_text):
    """
    Resolve relative links to absolute Google Cloud documentation URLs.
    """
    # Replace href="/..." with href="https://cloud.google.com/..."
    resolved = re.sub(
        r'href\s*=\s*"/([^"]+)"',
        r'href="https://cloud.google.com/\1"',
        html_text
    )
    # Also resolve target="_blank" for all links to open in a new tab
    resolved = re.sub(
        r'<a\s+(?!.*?target=)',
        r'<a target="_blank" rel="noopener noreferrer" ',
        resolved
    )
    return resolved

def clean_and_format_text(html_content):
    """
    Remove HTML tags and collapse whitespace to generate a clean text snippet.
    """
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', '', html_content)
    # Unescape common HTML entities
    text = text.replace('&nbsp;', ' ').replace('&lt;', '<').replace('&gt;', '>').replace('&amp;', '&').replace('&quot;', '"').replace('&#39;', "'")
    # Collapse multiple whitespaces
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_feed_content(feed_text):
    """
    Parse Atom feed text, split multi-heading entries into separate updates.
    """
    parsed = feedparser.parse(feed_text)
    all_updates = []
    
    for entry in parsed.entries:
        date_str = entry.title  # e.g., "June 17, 2026"
        entry_id = entry.id
        updated_iso = entry.get('updated', '')
        
        content_html = entry.content[0].value if 'content' in entry else entry.summary
        content_html = resolve_links(content_html)
        
        # Split entry by <h3> tags, which separate different updates of the day
        parts = re.split(r'<h3>', content_html)
        
        if len(parts) == 1:
            # No <h3> tags found, treat the whole entry as a single update
            text_content = clean_and_format_text(content_html)
            all_updates.append({
                "id": f"{entry_id}-0",
                "date": date_str,
                "updated_iso": updated_iso,
                "type": "General",
                "html": content_html,
                "text": text_content
            })
            continue
            
        # The first part is text before the first <h3> (should be empty or whitespace)
        # If it has meaningful text, keep it as a general update
        if parts[0].strip() and not parts[0].strip().isspace():
            text_content = clean_and_format_text(parts[0])
            all_updates.append({
                "id": f"{entry_id}-pre",
                "date": date_str,
                "updated_iso": updated_iso,
                "type": "General",
                "html": parts[0],
                "text": text_content
            })
            
        for idx, part in enumerate(parts[1:]):
            if not part.strip():
                continue
            
            subparts = part.split('</h3>', 1)
            if len(subparts) == 2:
                update_type = subparts[0].strip()
                html_body = subparts[1].strip()
            else:
                update_type = "General"
                html_body = subparts[0].strip()
                
            text_content = clean_and_format_text(html_body)
            
            # Map common update types to standard categories
            normalized_type = update_type.capitalize()
            if "feature" in normalized_type.lower():
                normalized_type = "Feature"
            elif "fix" in normalized_type.lower() or "issue" in normalized_type.lower():
                normalized_type = "Fix"
            elif "deprecation" in normalized_type.lower() or "deprecated" in normalized_type.lower():
                normalized_type = "Deprecation"
            elif "announcement" in normalized_type.lower():
                normalized_type = "Announcement"
            
            all_updates.append({
                "id": f"{entry_id}-{idx}",
                "date": date_str,
                "updated_iso": updated_iso,
                "type": normalized_type,
                "html": html_body,
                "text": text_content
            })
            
    return all_updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or not cache["data"] or (current_time - cache["last_updated"] > CACHE_TIMEOUT):
        try:
            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
            response = requests.get(FEED_URL, headers=headers, timeout=10)
            response.raise_for_status()
            
            updates = parse_feed_content(response.text)
            
            # Save backup of the parsed updates in PDF format named by date
            today_str = time.strftime("%Y-%m-%d")
            backup_pdf = os.path.join(BACKUP_DIR, f"feed_{today_str}.pdf")
            temp_txt = os.path.join(BACKUP_DIR, f"temp_feed_{today_str}.txt")
            
            try:
                # Compile a readable plain text report of the release notes
                report_lines = [
                    "============================================================",
                    "            GOOGLE CLOUD BIGQUERY RELEASE NOTES BACKUP",
                    f"            Backup Date: {today_str}",
                    "============================================================",
                    ""
                ]
                for upd in updates:
                    report_lines.extend([
                        f"Date: {upd['date']}",
                        f"Type: {upd['type']}",
                        "-" * 60,
                        upd['text'],
                        "~" * 60,
                        ""
                    ])
                
                # Write to temp file
                with open(temp_txt, "w", encoding="utf-8") as f:
                    f.write("\n".join(report_lines))
                
                # Convert temp file to PDF using macOS built-in cupsfilter
                with open(backup_pdf, "wb") as pdf_out:
                    subprocess.run(
                        ["cupsfilter", temp_txt],
                        stdout=pdf_out,
                        stderr=subprocess.DEVNULL,
                        check=True
                    )
            except Exception as backup_err:
                app.logger.error(f"Error generating PDF backup file: {backup_err}")
            finally:
                # Clean up temporary file
                if os.path.exists(temp_txt):
                    try:
                        os.remove(temp_txt)
                    except Exception:
                        pass

            cache["data"] = updates
            cache["last_updated"] = current_time
        except Exception as e:
            # If fetch fails but cache exists, return stale cache as backup
            if cache["data"]:
                return jsonify({
                    "success": True,
                    "data": cache["data"],
                    "source": "cache_fallback",
                    "error": str(e)
                })
            return jsonify({
                "success": False,
                "error": f"Failed to fetch feed: {str(e)}"
            }), 500
            
    return jsonify({
        "success": True,
        "data": cache["data"],
        "source": "api" if force_refresh else "cache"
    })

if __name__ == '__main__':
    app.run(debug=True, port=8080)
