"""Unit tests for the resume parser.

These operate on raw text (and a generated DOCX), so no sample PDFs are needed.
The most important test is ``test_work_experience_not_swallowed_by_software`` —
it guards against the regression where a job title containing "Software" was
misclassified as a skills-section header, silently dropping work experience.
"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from docx import Document  # noqa: E402

import resume_parser as rp  # noqa: E402


SAMPLE_RESUME = """John Smith
john.smith@example.com
+1-555-123-4567

Technical Skills
Python, JavaScript, React, Docker, AWS, PostgreSQL

Work Experience
Senior Software Engineer at Acme Corp 2019-2023
- Built scalable web applications using React and Node.js.

Education
B.Sc. Computer Science, MIT University 2015-2019
"""


# --- detect_section --------------------------------------------------------

@pytest.mark.parametrize("line,expected", [
    ("Technical Skills", "skills"),
    ("  SKILLS:", "skills"),
    ("Work Experience", "work_experience"),
    ("EDUCATION", "education"),
    ("Projects", "projects"),
    ("Certifications", "other"),
])
def test_detect_section_matches_headers(line, expected):
    assert rp.detect_section(line) == expected


@pytest.mark.parametrize("line", [
    "Senior Software Engineer at Acme Corp 2019-2023",
    "Built software for enterprise clients",
    "I have skills in many areas of the business",
    "",
])
def test_detect_section_ignores_content_lines(line):
    assert rp.detect_section(line) is None


# --- extract_sections (the core regression) --------------------------------

def test_work_experience_not_swallowed_by_software():
    sections = rp.extract_sections(SAMPLE_RESUME)
    # The job title line must be captured as work experience, not treated as a
    # "skills" header because it contains the word "Software".
    descriptions = " ".join(e["description"] for e in sections["work_experience"]).lower()
    assert sections["work_experience"], "work experience should not be empty"
    assert "software engineer" in descriptions


def test_skills_section_extracted():
    sections = rp.extract_sections(SAMPLE_RESUME)
    skills = set(sections["skills"])
    for expected in {"python", "javascript", "react", "docker", "aws", "postgresql"}:
        assert expected in skills


def test_education_extracted():
    sections = rp.extract_sections(SAMPLE_RESUME)
    assert any("MIT University" in e["degree"] for e in sections["education"])


# --- clean_skill -----------------------------------------------------------

def test_clean_skill_normalizes_whitespace_and_case():
    assert rp.clean_skill("  React.JS  ") == "react.js"
    assert rp.clean_skill("Machine_Learning") == "machine learning"


def test_clean_skill_applies_mapping():
    # Mapping keys are matched after normalization (lowercased).
    assert rp.clean_skill("TanStack Querry") == "TanStack Query"


# --- combine_work_experience_entries ---------------------------------------

def test_combine_work_experience_entries_groups_bullets():
    entries = [
        "Front End Developer | Acme | 2020-2022",
        "• Delivered a React dashboard.",
        "• Improved load time by 40%.",
    ]
    combined = rp.combine_work_experience_entries(entries)
    assert combined
    assert all("description" in c for c in combined)


# --- extract_basic_info ----------------------------------------------------

def test_extract_basic_info_email_and_phone():
    info = rp.extract_basic_info(SAMPLE_RESUME)
    assert info["email"] == "john.smith@example.com"
    assert info["phone"].replace("-", "").endswith("5551234567")


# --- DOCX extraction -------------------------------------------------------

def test_extract_text_from_docx(tmp_path):
    doc = Document()
    doc.add_paragraph("Jane Doe")
    doc.add_paragraph("Skills")
    doc.add_paragraph("Python, Flask")
    path = tmp_path / "resume.docx"
    doc.save(path)

    text = rp.extract_text_from_docx(path)
    assert "Jane Doe" in text
    assert "Flask" in text


def test_extract_text_dispatches_by_extension(tmp_path):
    doc = Document()
    doc.add_paragraph("Hello")
    path = tmp_path / "r.docx"
    doc.save(path)
    assert "Hello" in rp.extract_text(path)

    with pytest.raises(rp.ResumeParserError):
        rp.extract_text(tmp_path / "r.txt")
