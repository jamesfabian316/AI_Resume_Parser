# AI Resume Parser

Extract personal details, education, work experience, and skills from **PDF and DOCX**
resumes, then rank candidates against a list of required skills. Built with Python,
Flask, pdfplumber, and spaCy, with a drag-and-drop web interface.

## Quick Start

You need **Python 3.11+** and **Git** installed. Copy-paste the block for your OS —
it clones the repo, sets up an isolated environment, installs everything (the spaCy
model is included), and starts the app.

**macOS / Linux**

```sh
git clone https://github.com/jamesfabian316/AI_Resume_Parser.git
cd AI_Resume_Parser
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/jamesfabian316/AI_Resume_Parser.git
cd AI_Resume_Parser
python -m venv venv
venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:5000** in your browser. That's it — no API keys or extra
downloads are required.

> First install downloads spaCy plus its English model (~50 MB), so it can take a few
> minutes. To stop the server, press `Ctrl+C`. Next time, just activate the virtual
> environment (`source venv/bin/activate` or `venv\Scripts\Activate.ps1`) and run
> `python app.py` again.

## Usage

1. Open **http://localhost:5000**.
2. Drag and drop or choose up to **20** resume files (PDF or DOCX, 5 MB each).
3. *(Optional)* Add **Required Skills** — type a skill and press **Enter** after each — to
   rank and match candidates.
4. Click **Analyze Resumes**.
5. Review the parsed details and the skills-matching summary. Click **View Details** on any
   row to see the full extracted education, work experience, skills, and AI summary.

## Features

- Extract personal information (name, email, phone)
- Parse education and work experience
- Identify skills and technologies, with optional AI-enhanced detection
- Match and rank multiple resumes against required skills
- Drag-and-drop web interface, PDF and DOCX support
- Uploaded files are processed in memory and deleted immediately after parsing

## System Requirements

- **Python 3.11 or higher** and **pip**
- **Git**
- 4 GB RAM minimum (8 GB recommended)
- Windows, macOS, or Linux
- Internet connection for the initial install (to download dependencies and the model)

To confirm your tools are ready:

```sh
python --version   # or python3 --version
git --version
```

## Configuration (optional)

The app runs out of the box. To enable AI-enhanced skill detection or change the host/port,
copy the example environment file and edit it:

```sh
cp .env.example .env      # Windows: copy .env.example .env
```

| Variable        | Default     | Description                                                        |
| --------------- | ----------- | ------------------------------------------------------------------ |
| `HF_API_TOKEN`  | *(empty)*   | Hugging Face token for AI skill detection. Optional.               |
| `FLASK_DEBUG`   | `false`     | Set to `true` for the local debugger. **Never enable in prod.**    |
| `HOST`          | `127.0.0.1` | Interface to bind.                                                  |
| `PORT`          | `5000`      | Port to serve on.                                                   |

Without `HF_API_TOKEN`, the rule-based parser still works fully.

## Running Tests

```sh
pip install -r requirements-dev.txt
pytest
```

## Project Structure

- **app.py** — Flask application: serves the UI and handles uploads
- **resume_parser.py** — text extraction and parsing logic (PDF & DOCX)
- **config.py** — central configuration (upload limits, regex patterns, section headers)
- **templates/index.html** — the web UI
- **static/style.css**, **static/script.js** — styling and front-end logic
- **requirements.txt** / **requirements-dev.txt** — runtime and development dependencies
- **tests/** — unit tests for the parser (`pytest`)
- **uploads/** — temporary storage for uploads (created automatically, auto-cleaned)

## Troubleshooting

- **`python` not found** — Try `python3` instead (macOS/Linux). On Windows, reinstall Python
  and check "Add Python to PATH".
- **PowerShell blocks `Activate.ps1`** — Run
  `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned`, then activate again.
- **spaCy model missing** — It installs automatically via `requirements.txt`. If needed, fetch
  it manually with `python -m spacy download en_core_web_sm`.
- **Port 5000 already in use** — Start on another port, e.g. `PORT=8000 python app.py`
  (Windows PowerShell: `$env:PORT=8000; python app.py`).
- **Permission errors during install** — Make sure the virtual environment is activated so you
  are not installing system-wide.

## Contributing

Contributions are welcome! Please feel free to open an issue or submit a Pull Request.

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
