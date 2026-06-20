# BigQuery Release Pulse 📡

A premium, interactive web application to track, filter, and share Google Cloud BigQuery Release Notes. 

Created during the **Google Kaggle 5-Day Intensive Vibe Coding** challenge, this application is built with a backend in **Python Flask** and a frontend in **pure vanilla HTML, CSS, and JavaScript**.

🚀 **GitHub Repo**: [github.com/zach-syu/bigquery-release-pulse](https://github.com/zach-syu/bigquery-release-pulse)

---

## ✨ Features

*   **Smart RSS Feed Parsing**: Instead of daily blocks, the backend parses the official Google Cloud BigQuery Atom feed and splits daily releases into individual, category-mapped card components (Features, Fixes, Announcements, Deprecations, and General).
*   **Absolute Link Resolution**: Automatically resolves relative Google Cloud documentation links in the feed into absolute URLs and sets them to open in a new tab.
*   **Real-time Filters & Search**: Search through release notes instantly or filter by release category.
*   **Multi-Select & Batch Share**: Select one or multiple updates. A floating action bar slides up, allowing you to copy their clean descriptions or bundle them into a single post for X (Twitter).
*   **Mock X Post Preview**: A real-time visual post preview card modeled after X's UI. It automatically styles URLs, `@mentions`, and `#hashtags` as active blue links.
*   **Smart Truncation**: Exceeded the 280-character limit? Click "Auto-Shorten" to trigger an intelligent algorithm that automatically trims bullet descriptions and collapses text to fit X's post limits without breaking your URLs or titles.
*   **Premium Visuals & Theme Toggle**: Supports light and dark mode with smooth transition states, custom-styled checkboxes, toast notifications, and shimmering skeleton loaders.
*   **In-Memory Caching**: Caches RSS results for 5 minutes with a manual, cache-busting refresh button in the header.

---

## 🛠️ Technology Stack

*   **Backend**: Python, Flask, `requests`, `feedparser`
*   **Frontend**: Vanilla HTML5, Vanilla CSS3 (Custom Variables, Grid/Flexbox), Vanilla ES6 JavaScript
*   **Sharing**: X (Twitter) Web Intents API

---

## 📂 Project Structure

```
├── app.py                 # Flask server & XML parsing/formatting logic
├── requirements.txt       # Python dependencies
├── .gitignore             # Git ignore configuration
├── backups/               # Date-named local PDF backups (git-ignored)
├── templates/
│   └── index.html         # Main dashboard layout and composer modal
└── static/
    ├── css/
    │   └── style.css      # Premium custom CSS system and animations
    └── js/
        └── app.js         # State management, filters, and mock card logic
```

---

## 📂 Automatic PDF Backups

*   Whenever the server pulls fresh updates from the Google feed, it compiles a clean, readable text report of all parsed release cards.
*   The server then converts this text report into a **PDF document** in the `backups/` directory, named by date (e.g., `feed_2026-06-20.pdf`).
*   This conversion utilizes macOS's native `/usr/sbin/cupsfilter` utility to generate PDFs locally, requiring **zero external python packages** or installations.
*   The `backups/` folder is explicitly listed in `.gitignore` to prevent backing up local downloads to your remote GitHub repository.

---

## 🚀 Setup & Running Locally

### 1. Prerequisites
Ensure you have Python 3.8+ installed on your system.

### 2. Installation
Clone the repository and navigate to the project directory:
```bash
git clone https://github.com/zach-syu/bigquery-release-pulse.git
cd bigquery-release-pulse
```

Create a virtual environment and activate it:
```bash
# Create venv
python3 -m venv .venv

# Activate venv (macOS/Linux)
source .venv/bin/activate

# Activate venv (Windows)
.venv\Scripts\activate
```

Install the dependencies:
```bash
pip install -r requirements.txt
```

### 3. Run the App
Start the Flask development server:
```bash
python app.py
```

Open your browser and visit:
👉 **[http://127.0.0.1:8080](http://127.0.0.1:8080)**

---

## ⚡ Kaggle Vibe Coding
This project was built as part of the Google Kaggle 5-Day Intensive Vibe Coding event. It focuses on clean code structure, modern UX/UI best practices, and zero external frontend framework dependencies for maximum performance and simplicity.
