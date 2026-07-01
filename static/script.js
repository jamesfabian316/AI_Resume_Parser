// State management
let selectedSkills = new Set()
let parsedResumes = []
let uploadInProgress = false
let currentFiles = new DataTransfer() // Store current file selection
let lastToggledDetails = null // Track last toggled details row

const MAX_FILES = 20
const allowed_extensions = ['pdf', 'docx']

// Debounce function for performance optimization
function debounce(func, wait) {
	let timeout
	return function executedFunction(...args) {
		const later = () => {
			clearTimeout(timeout)
			func(...args)
		}
		clearTimeout(timeout)
		timeout = setTimeout(later, wait)
	}
}

// Escape untrusted text before inserting it into innerHTML. Resume content is
// attacker-controlled (a PDF/DOCX can contain anything), so every interpolated
// value must be escaped to prevent DOM-based XSS.
function escapeHtml(value) {
	if (value === null || value === undefined) return ''
	return String(value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')
}

// DOM Elements
const overlay = document.getElementById('loading-overlay')
const form = document.getElementById('uploadForm')
const fileInput = document.getElementById('resumes')
const skillInput = document.getElementById('skillInput')
const skillTags = document.getElementById('skillTags')
const resultDiv = document.getElementById('result')
const parsedDataDiv = document.getElementById('parsed-data')
const totalCountSpan = document.getElementById('totalCount')
const matchCountSpan = document.getElementById('matchCount')
const showMatchingOnlyCheckbox = document.getElementById('showMatchingOnly')
const submitButton = document.querySelector('.submit-btn')
const selectedFilesContainer = document.getElementById('selectedFiles')

// Containers for upload errors and the results table.
const errorsContainer = document.createElement('div')
errorsContainer.className = 'upload-errors'
resultDiv.insertBefore(errorsContainer, parsedDataDiv)

const summaryTableContainer = document.createElement('div')
summaryTableContainer.className = 'summary-table-container'
resultDiv.insertBefore(summaryTableContainer, parsedDataDiv)

// The static results grid is unused; keep it hidden.
if (parsedDataDiv) parsedDataDiv.style.display = 'none'

// Hide loading overlay once the page loads
window.addEventListener('load', () => {
	if (overlay) overlay.style.display = 'none'
})

// Add drag and drop support
const fileLabel = document.querySelector('.file-label')

fileLabel.addEventListener('dragover', (e) => {
	e.preventDefault()
	e.stopPropagation()
	fileLabel.classList.add('dragover')
})

fileLabel.addEventListener('dragleave', (e) => {
	e.preventDefault()
	e.stopPropagation()
	fileLabel.classList.remove('dragover')
})

fileLabel.addEventListener('drop', (e) => {
	e.preventDefault()
	e.stopPropagation()
	fileLabel.classList.remove('dragover')

	let files = []
	if (e.dataTransfer.items) {
		files = [...e.dataTransfer.items]
			.filter((item) => item.kind === 'file')
			.map((item) => item.getAsFile())
	} else {
		files = [...e.dataTransfer.files]
	}

	if (handleFiles(files)) {
		fileInput.files = currentFiles.files
		updateFileDisplay()
	}
})

// Optimize file handling
const handleFiles = (files) => {
	const validFiles = Array.from(files).filter(
		(file) => file && allowed_extensions.includes(file.name.split('.').pop().toLowerCase())
	)

	const newFiles = validFiles.filter((file) => {
		const isDuplicate = Array.from(currentFiles.files).some(
			(existing) =>
				existing.name === file.name &&
				existing.size === file.size &&
				existing.lastModified === file.lastModified
		)
		return !isDuplicate
	})

	if (newFiles.length + currentFiles.files.length > MAX_FILES) {
		alert(`You can only select up to ${MAX_FILES} files in total.`)
		return false
	}

	newFiles.forEach((file) => currentFiles.items.add(file))
	return true
}

// Optimize file display update
const updateFileDisplay = () => {
	const fragment = document.createDocumentFragment()
	const files = Array.from(currentFiles.files)

	const fileCount = document.createElement('div')
	fileCount.className = 'file-count'
	fileCount.innerHTML = `
		<div>Selected Files <span>(${files.length}/${MAX_FILES})</span></div>
		${
			files.length > 0
				? '<button type="button" data-action="clear" class="remove-file">Clear All</button>'
				: ''
		}
	`
	fragment.appendChild(fileCount)

	const fileItemsContainer = document.createElement('div')
	fileItemsContainer.className = 'file-items-container'

	files.forEach((file, index) => {
		const fileItem = document.createElement('div')
		fileItem.className = 'file-item'
		fileItem.innerHTML = `
			<span class="file-name" title="${escapeHtml(file.name)}">
				<i class="fas fa-file-alt"></i>
				${escapeHtml(file.name)}
				<small>(${formatFileSize(file.size)})</small>
			</span>
			<button type="button" class="remove-file" data-action="remove" data-index="${index}">
				<i class="fas fa-times"></i>
			</button>
		`
		fileItemsContainer.appendChild(fileItem)
	})

	fragment.appendChild(fileItemsContainer)
	selectedFilesContainer.innerHTML = ''
	selectedFilesContainer.appendChild(fragment)

	submitButton.innerHTML =
		files.length > 0
			? `<i class="fas fa-robot"></i><span>Analyze ${files.length} Resume${
					files.length !== 1 ? 's' : ''
			  }</span>`
			: '<i class="fas fa-robot"></i><span>Analyze Resumes</span>'
	submitButton.disabled = files.length === 0
}

// Delegated handlers for the dynamically rendered file list.
selectedFilesContainer.addEventListener('click', (e) => {
	const clearBtn = e.target.closest('[data-action="clear"]')
	if (clearBtn) {
		clearAllFiles()
		return
	}
	const removeBtn = e.target.closest('[data-action="remove"]')
	if (removeBtn) {
		removeFile(Number(removeBtn.dataset.index))
	}
})

// Format file size
function formatFileSize(bytes) {
	if (bytes === 0) return '0 B'
	const k = 1024
	const sizes = ['B', 'KB', 'MB', 'GB']
	const i = Math.floor(Math.log(bytes) / Math.log(k))
	return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

// Remove individual file
function removeFile(index) {
	const dt = new DataTransfer()
	const files = Array.from(currentFiles.files)
	files.splice(index, 1)
	files.forEach((file) => dt.items.add(file))
	currentFiles = dt
	fileInput.files = currentFiles.files
	updateFileDisplay()
}

// Clear all files
function clearAllFiles() {
	currentFiles = new DataTransfer()
	fileInput.files = currentFiles.files
	updateFileDisplay()
}

function calculateMatchScore(resume) {
	if (!resume || !Array.isArray(resume.skills)) {
		console.error('Invalid resume data:', resume)
		return {
			score: 0,
			matches: [],
			missingSkills: Array.from(selectedSkills),
			hasAllRequiredSkills: false,
		}
	}

	if (selectedSkills.size === 0) {
		return { score: 0, matches: [], missingSkills: [], hasAllRequiredSkills: false }
	}

	const normalizedResumeSkills = new Set(
		resume.skills.map((s) =>
			String(s)
				.toLowerCase()
				.trim()
				.replace(/[-_\s]+/g, ' ')
		)
	)

	const matches = []
	const missingSkills = []

	for (const requiredSkill of selectedSkills) {
		const normalizedSkill = requiredSkill
			.toLowerCase()
			.trim()
			.replace(/[-_\s]+/g, ' ')

		if (normalizedResumeSkills.has(normalizedSkill)) {
			matches.push(requiredSkill)
			continue
		}

		const foundInSkill = Array.from(normalizedResumeSkills).find(
			(skill) => skill.includes(normalizedSkill) || normalizedSkill.includes(skill)
		)

		if (foundInSkill) {
			matches.push(requiredSkill)
		} else {
			missingSkills.push(requiredSkill)
		}
	}

	const hasAllRequiredSkills = matches.length === selectedSkills.size
	const score = hasAllRequiredSkills
		? 100
		: Math.round((matches.length / selectedSkills.size) * 100)

	return { score, matches, missingSkills, hasAllRequiredSkills }
}

// Render the results table. Works with or without required skills selected.
const displayResults = debounce((filterMatching = false) => {
	const hasSkills = selectedSkills.size > 0
	let displayedResumes = [...parsedResumes]

	if (filterMatching && hasSkills) {
		displayedResumes = displayedResumes.filter((r) => r.hasAllRequiredSkills)
	}

	displayedResumes.sort((a, b) => {
		if (a.hasAllRequiredSkills !== b.hasAllRequiredSkills) {
			return b.hasAllRequiredSkills - a.hasAllRequiredSkills
		}
		return (b.matchingSkills || []).length - (a.matchingSkills || []).length
	})

	summaryTableContainer.innerHTML = generateSummaryTable(displayedResumes, hasSkills)
}, 100)

function generateSummaryTable(displayedResumes, hasSkills) {
	if (!displayedResumes.length) {
		return '<div class="summary-table"><p class="no-results">No resumes to display.</p></div>'
	}

	const headerCells = hasSkills
		? `<th>Resume File</th><th>Candidate Name</th><th>Contact Info</th>
		   <th>Matching Skills (${selectedSkills.size} Required)</th><th>Match Score</th>
		   <th>Missing Skills</th><th>Actions</th>`
		: `<th>Resume File</th><th>Candidate Name</th><th>Contact Info</th>
		   <th>Skills Found</th><th>Actions</th>`

	const title = hasSkills ? 'Skills Matching Summary' : 'Parsed Resumes'

	return `
		<div class="summary-table">
			<h3>${title}</h3>
			<table>
				<thead><tr>${headerCells}</tr></thead>
				<tbody>
					${displayedResumes.map((resume, index) => generateTableRow(resume, index, hasSkills)).join('')}
				</tbody>
			</table>
		</div>
	`
}

function generateTableRow(resume, index, hasSkills) {
	if (!resume) return ''

	const colSpan = hasSkills ? 7 : 5
	const contact = `
		${resume.email ? `<div>📧 ${escapeHtml(resume.email)}</div>` : ''}
		${resume.phone ? `<div>📱 ${escapeHtml(resume.phone)}</div>` : ''}
	`

	const skillCells = hasSkills
		? `
			<td>
				${
					(resume.matchingSkills || []).length > 0
						? `<span class="matching-skills">${resume.matchingSkills.map(escapeHtml).join(', ')}</span>`
						: '<span class="no-match">None</span>'
				}
			</td>
			<td class="match-count">
				<span class="${resume.hasAllRequiredSkills ? 'perfect-match' : ''}">
					${(resume.matchingSkills || []).length} / ${selectedSkills.size}
				</span>
			</td>
			<td>
				${
					(resume.missingSkills || []).length > 0
						? `<span class="missing-skills">${resume.missingSkills.map(escapeHtml).join(', ')}</span>`
						: '<span class="no-missing">None</span>'
				}
			</td>
		`
		: `
			<td>
				<span class="matching-skills">${
					(resume.skills || []).length
						? resume.skills.map(escapeHtml).join(', ')
						: '<span class="no-match">None detected</span>'
				}</span>
			</td>
		`

	return `
		<tr class="${hasSkills && resume.hasAllRequiredSkills ? 'full-match' : ''}">
			<td class="filename">${escapeHtml(resume.filename || 'N/A')}</td>
			<td>${escapeHtml(resume.name || 'Unknown')}</td>
			<td>${contact}</td>
			${skillCells}
			<td>
				<button class="view-details-btn" type="button" data-index="${index}">View Details</button>
			</td>
		</tr>
		<tr id="details-${index}" class="resume-details" style="display: none;">
			<td colspan="${colSpan}">
				<div class="details-content">${generateDetailsContent(resume)}</div>
			</td>
		</tr>
	`
}

function generateDetailsContent(resume) {
	if (!resume) return ''

	const matchingLower = new Set((resume.matchingSkills || []).map((s) => String(s).toLowerCase()))

	return `
		<div class="section">
			<h4>Education</h4>
			<ul>
				${
					(resume.education || []).length
						? (resume.education || [])
								.map((edu) => `<li>${escapeHtml(edu.degree || edu)}</li>`)
								.join('')
						: '<li class="empty">No education details found.</li>'
				}
			</ul>
		</div>
		<div class="section">
			<h4>Work Experience</h4>
			<ul>
				${
					(resume.work_experience || []).length
						? (resume.work_experience || [])
								.map((exp) => `<li>${escapeHtml(exp.description || exp)}</li>`)
								.join('')
						: '<li class="empty">No work experience found.</li>'
				}
			</ul>
		</div>
		<div class="section">
			<h4>All Skills</h4>
			<div class="skills-list">
				${(resume.skills || [])
					.map(
						(skill) =>
							`<span class="skill-tag ${
								matchingLower.has(String(skill).toLowerCase()) ? 'matching' : ''
							}">${escapeHtml(skill)}</span>`
					)
					.join('')}
			</div>
		</div>
		${
			resume.ai_summary
				? `<div class="section"><h4>AI Summary</h4><p>${escapeHtml(resume.ai_summary)}</p></div>`
				: ''
		}
	`
}

// Toggle details via event delegation (the table is re-rendered on each update).
summaryTableContainer.addEventListener('click', (e) => {
	const btn = e.target.closest('.view-details-btn')
	if (!btn) return
	toggleResumeDetails(btn.dataset.index)
})

function toggleResumeDetails(index) {
	const detailsRow = document.getElementById(`details-${index}`)
	if (!detailsRow) return

	if (lastToggledDetails && lastToggledDetails !== detailsRow) {
		lastToggledDetails.style.display = 'none'
	}

	if (detailsRow.style.display === 'none') {
		detailsRow.style.display = 'table-row'
		detailsRow.style.opacity = '0'
		setTimeout(() => {
			detailsRow.style.transition = 'opacity 0.3s ease-in-out'
			detailsRow.style.opacity = '1'
		}, 10)
		lastToggledDetails = detailsRow
	} else {
		detailsRow.style.opacity = '0'
		setTimeout(() => {
			detailsRow.style.display = 'none'
			lastToggledDetails = null
		}, 300)
	}
}

// Event Listeners
fileInput.addEventListener('change', function () {
	if (handleFiles(this.files)) {
		this.files = currentFiles.files
		updateFileDisplay()
	}
})

skillInput.addEventListener('keydown', (e) => {
	if (e.key === 'Enter') {
		e.preventDefault()
		const skill = skillInput.value.trim().toLowerCase()
		if (skill && !selectedSkills.has(skill)) {
			selectedSkills.add(skill)
			addSkillTag(skill)
			skillInput.value = ''
			updateMatchingScores()
		}
	}
})

skillTags.addEventListener('click', (e) => {
	const btn = e.target.closest('button[data-skill]')
	if (!btn) return
	removeSkill(btn.dataset.skill)
})

form.addEventListener('submit', async function (e) {
	e.preventDefault()
	if (uploadInProgress) return

	const files = currentFiles.files
	if (!files.length) {
		alert('Please select at least one resume to analyze.')
		return
	}

	uploadInProgress = true
	overlay.style.display = 'flex'
	resultDiv.style.display = 'none'
	errorsContainer.innerHTML = ''
	parsedResumes = []
	submitButton.disabled = true

	try {
		const { results, errors } = await processFiles(files)
		parsedResumes = results
		renderUploadErrors(errors)
		resultDiv.style.display = 'block'
		updateMatchingScores()
	} catch (error) {
		alert('Error processing resumes: ' + error.message)
	} finally {
		overlay.style.display = 'none'
		submitButton.disabled = false
		uploadInProgress = false
		updateFileDisplay()
	}
})

showMatchingOnlyCheckbox.addEventListener('change', function () {
	displayResults(this.checked)
})

// Upload all files in a single request; the backend processes them concurrently.
async function processFiles(files) {
	const formData = new FormData()
	Array.from(files).forEach((file) => formData.append('resume', file))

	submitButton.textContent = `Processing ${files.length} resume${files.length !== 1 ? 's' : ''}...`

	const response = await fetch('/upload', { method: 'POST', body: formData })

	if (!response.ok) {
		let message = `Upload failed (${response.status})`
		try {
			const err = await response.json()
			message = err.error || message
		} catch (_) {
			/* response had no JSON body */
		}
		throw new Error(message)
	}

	const data = await response.json()
	const results = (data.results || []).map((result) => ({
		filename: result.filename || 'Unknown',
		name: result.name || 'Unknown',
		email: result.email || '',
		phone: result.phone || '',
		education: result.education || [],
		work_experience: result.work_experience || [],
		skills: result.skills || [],
		ai_summary: result.ai_summary || '',
		matchingSkills: [],
		missingSkills: [],
		hasAllRequiredSkills: false,
	}))

	submitButton.textContent = 'Analysis Complete!'
	setTimeout(() => {
		submitButton.innerHTML = `<i class="fas fa-robot"></i><span>Analyze ${
			results.length
		} Resume${results.length !== 1 ? 's' : ''}</span>`
	}, 2000)

	return { results, errors: data.errors || [] }
}

function renderUploadErrors(errors) {
	if (!errors || !errors.length) {
		errorsContainer.innerHTML = ''
		return
	}
	errorsContainer.innerHTML = `
		<div class="error-banner">
			<i class="fas fa-exclamation-triangle"></i>
			<strong>${errors.length} file${errors.length !== 1 ? 's' : ''} could not be processed:</strong>
			<ul>${errors.map((err) => `<li>${escapeHtml(err)}</li>`).join('')}</ul>
		</div>
	`
}

function addSkillTag(skill) {
	const tag = document.createElement('div')
	tag.className = 'skill-tag'
	tag.innerHTML = `${escapeHtml(skill)}<button type="button" data-skill="${escapeHtml(
		skill
	)}">&times;</button>`
	skillTags.appendChild(tag)
}

function removeSkill(skill) {
	selectedSkills.delete(String(skill).toLowerCase())
	updateSkillTags()
	updateMatchingScores()
}

function updateSkillTags() {
	skillTags.innerHTML = ''
	selectedSkills.forEach(addSkillTag)
}

function updateMatchingScores() {
	parsedResumes.forEach((resume) => {
		const { score, matches, missingSkills, hasAllRequiredSkills } = calculateMatchScore(resume)
		resume.matchScore = score
		resume.matchingSkills = matches
		resume.missingSkills = missingSkills
		resume.hasAllRequiredSkills = hasAllRequiredSkills
	})

	const matchingResumes = parsedResumes.filter((r) => r.hasAllRequiredSkills)
	totalCountSpan.textContent = parsedResumes.length
	matchCountSpan.textContent = selectedSkills.size > 0 ? matchingResumes.length : '—'

	displayResults(showMatchingOnlyCheckbox.checked)
}
