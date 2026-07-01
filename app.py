import logging
import os
import tempfile
from pathlib import Path
from typing import Optional, Tuple, Union, List, Dict
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

from flask import Flask, Response, jsonify, request, render_template, current_app
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from werkzeug.utils import secure_filename
from werkzeug.datastructures import FileStorage

from config import (
    ALLOWED_EXTENSIONS,
    MAX_CONTENT_LENGTH,
    MAX_FILE_SIZE,
    MAX_FILES,
    UPLOAD_FOLDER,
    HF_API_TOKEN,
)
from resume_parser import ResumeParserError, parse_resume

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Verify Hugging Face API token
if not HF_API_TOKEN:
    logger.warning("No Hugging Face API token found. AI-enhanced skill detection will be disabled.")
else:
    logger.info("Hugging Face API token loaded successfully.")

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = MAX_CONTENT_LENGTH
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_WORKERS'] = 4  # Limit concurrent file processing

# Setup rate limiting with custom error handler
limiter = Limiter(
    app=app,
    key_func=get_remote_address,
    default_limits=["100 per day", "10 per minute"]
)

@lru_cache(maxsize=128)
def allowed_file(filename: str) -> bool:
    """Cache frequently checked file extensions."""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def _file_size(file: FileStorage) -> int:
    """Return the size of an uploaded file in bytes without consuming it."""
    stream = file.stream
    stream.seek(0, os.SEEK_END)
    size = stream.tell()
    stream.seek(0)
    return size

def validate_files(files: List[FileStorage]) -> Tuple[Optional[str], Optional[int]]:
    """Validate uploaded files with improved error messages."""
    if not files:
        return "No files were uploaded. Please select at least one resume file.", 400

    if len(files) > MAX_FILES:
        return f"Maximum {MAX_FILES} files allowed. You uploaded {len(files)} files.", 400

    invalid_files = []
    oversized_files = []
    max_mb = MAX_FILE_SIZE / (1024 * 1024)
    for file in files:
        if not file.filename:
            return "One or more files have no name. Please ensure all files are properly selected.", 400

        if not allowed_file(file.filename):
            invalid_files.append(file.filename)
        elif _file_size(file) > MAX_FILE_SIZE:
            oversized_files.append(file.filename)

    if invalid_files:
        return f"Invalid file type(s): {', '.join(invalid_files)}. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}", 400

    if oversized_files:
        return f"File(s) exceed the {max_mb:.0f}MB limit: {', '.join(oversized_files)}", 400

    return None, None

def process_resume(file: FileStorage) -> Dict:
    """Process a single resume file, saving it to a unique temp path.

    Using a unique temporary file (rather than the user-supplied name) avoids
    collisions and overwrites when several uploads share a filename and are
    processed concurrently.
    """
    display_name = secure_filename(file.filename) or "resume"
    suffix = Path(display_name).suffix.lower()
    fd, tmp_name = tempfile.mkstemp(suffix=suffix, dir=str(UPLOAD_FOLDER))
    os.close(fd)
    file_path = Path(tmp_name)

    try:
        file.save(file_path)
        result = parse_resume(file_path)
        result['filename'] = file.filename  # Preserve original name for display
        return result
    except Exception as e:
        logger.error("Error processing %s: %s", display_name, str(e))
        raise
    finally:
        try:
            file_path.unlink(missing_ok=True)
        except Exception as e:
            logger.error("Failed to delete uploaded file %s: %s", file_path, str(e))

def process_files_batch(files: List[FileStorage]) -> Tuple[List[Dict], List[str]]:
    """Process multiple files concurrently, returning results and per-file errors."""
    with ThreadPoolExecutor(max_workers=current_app.config['MAX_WORKERS']) as executor:
        future_to_name = {
            executor.submit(process_resume, file): (secure_filename(file.filename) or "resume")
            for file in files
        }
        results = []
        errors = []

        for future in future_to_name:
            name = future_to_name[future]
            try:
                results.append(future.result())
            except Exception as e:
                errors.append(f"{name}: {str(e)}")
                logger.error("Failed to process %s: %s", name, str(e))

        if errors and not results:
            raise ResumeParserError(f"All files failed to process. Errors: {'; '.join(errors)}")

        return results, errors

@app.route("/")
def index() -> str:
    """Render the main page."""
    return render_template("index.html")

@app.route("/upload", methods=["POST"])
@limiter.limit("30 per minute")
def upload_file() -> Union[Response, Tuple[Response, int]]:
    """Handle resume file upload and parsing with improved error handling."""
    try:
        files = request.files.getlist("resume")
        error, status_code = validate_files(files)
        if error:
            return jsonify({"error": error}), status_code

        # Ensure upload directory exists
        UPLOAD_FOLDER.mkdir(exist_ok=True, parents=True)

        try:
            results, errors = process_files_batch(files)

            if not results:
                return jsonify({
                    "error": "No resumes could be processed. Please check file formats and try again."
                }), 400

            return jsonify({"results": results, "errors": errors})

        except ResumeParserError as e:
            logger.error("Resume parsing error: %s", str(e))
            return jsonify({"error": str(e)}), 400
        except Exception as e:
            logger.exception("Unexpected error processing resumes:")
            return jsonify({
                "error": "An unexpected error occurred while processing the resumes. Please try again."
            }), 500
                
    except Exception as e:
        logger.exception("Unexpected error in upload handler:")
        return jsonify({
            "error": "Internal server error. Please try again later."
        }), 500

@app.errorhandler(413)
def request_entity_too_large(error: Exception) -> Tuple[Response, int]:
    """Handle file too large error with clearer message."""
    max_size_mb = MAX_CONTENT_LENGTH / (1024 * 1024)
    return jsonify({
        "error": f"Total upload too large. Maximum is {MAX_FILES} files "
                 f"({MAX_FILE_SIZE / (1024 * 1024):.0f}MB each, {max_size_mb:.0f}MB total)."
    }), 413

@app.errorhandler(429)
def ratelimit_handler(error: Exception) -> Tuple[Response, int]:
    """Handle rate limit exceeded error."""
    return jsonify({
        "error": "Too many requests. Please wait before trying again."
    }), 429

if __name__ == "__main__":
    # Never enable the Werkzeug debugger unless explicitly requested — it allows
    # arbitrary code execution if the port is reachable.
    debug = os.environ.get("FLASK_DEBUG", "").lower() in ("1", "true", "yes", "on")
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "5000"))
    app.run(host=host, port=port, debug=debug)
