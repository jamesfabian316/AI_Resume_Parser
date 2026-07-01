import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# API Configuration
HF_API_TOKEN = os.getenv('HF_API_TOKEN', '')
HF_API_TIMEOUT = 30  # seconds

# File Upload Configuration
UPLOAD_FOLDER = Path('uploads')
MAX_FILE_SIZE = 5 * 1024 * 1024          # 5MB per file
MAX_FILES = 20                            # Maximum number of files per request
MAX_CONTENT_LENGTH = MAX_FILE_SIZE * MAX_FILES  # Total request size cap
ALLOWED_EXTENSIONS = {'pdf', 'docx'}

# Model Configuration
SPACY_MODEL = 'en_core_web_sm'

# Regex Patterns
EMAIL_PATTERN = r'[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+'
PHONE_PATTERN = r'(\+\d{1,3}-?)?\d{3}-?\d{3}-?\d{4}'
EDUCATION_PATTERN = r'(college|university|institute|iit|b\.\w+\.|m\.\w+\.|phd|pursuing|\d{4}.*\d{4}|\d{4}-present)'
WORK_TITLE_PATTERN = r'[\|\$\.\•]+.*(react|javascript|python|css|html|typescript|mysql)'
WORK_DATE_PATTERN = r'\d{4}.*(present|\d{4})'
SKILLS_PATTERN = r'^(www\.|\d+|-+|\s+|james|fabian|linkedin|github|es6\+)'
SKILLS_NOISE_PATTERN = r'^(to|and|for|a|of|the|in|by|with|from|on|at)$'

# Section header definitions.
#
# Each line of a resume is matched against these *whole-line* header names
# (after normalization). Matching the full line — rather than searching for a
# keyword anywhere in the line — prevents content lines such as
# "Senior Software Engineer at Acme Corp" from being mistaken for a "skills"
# header just because they contain the word "software".
SECTION_HEADERS = {
    'skills': {
        'technical skills', 'skills', 'technologies', 'programming languages',
        'competencies', 'core competencies', 'expertise', 'technical expertise',
        'proficiencies', 'technical proficiencies', 'tools', 'software',
        'qualifications', 'professional skills', 'key skills',
        'technical skills & tools', 'languages & technologies',
        'professional expertise', 'tech stack', 'technical proficiency',
    },
    'work_experience': {
        'experience', 'work experience', 'professional experience',
        'employment', 'employment history', 'work history',
        'professional background', 'career history',
    },
    'education': {
        'education', 'academic background', 'academics', 'education & training',
        'educational background',
    },
    'projects': {
        'projects', 'personal projects', 'academic projects',
        'notable projects', 'selected projects',
    },
    'awards': {
        'awards', 'achievements', 'honors', 'awards & achievements',
        'accomplishments', 'honors & awards',
    },
    'volunteering': {
        'volunteering', 'volunteer experience', 'volunteer work',
        'community involvement',
    },
    'hobbies': {
        'hobbies', 'interests', 'hobbies & interests', 'personal interests',
    },
    # Headers that should simply *end* the previous section without capturing
    # their content (prevents leakage into skills, etc.).
    'other': {
        'certifications', 'certificates', 'licenses & certifications',
        'languages', 'references', 'summary', 'objective', 'profile',
        'contact', 'about me',
    },
}

# Skill Mapping
SKILL_MAPPING = {
    'tanstack querry': 'TanStack Query',
    'javascript (es6+)': 'JavaScript',
}
