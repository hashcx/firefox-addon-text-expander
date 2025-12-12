// options/options.js

// Global array to hold all entries loaded from storage
let allEntries = [];
const ENTRIES_KEY = 'entries';

// Global variables to store prefix conflict status for display
let prefixConflictType = null;
let conflictingTrigger = null;

// Global set to track tags selected in the form (for new or edited entries)
let selectedEntryTags = new Set(); 
// Global set to track currently selected filter tags
let selectedFilterTags = new Set();


/**
 * --- Data Storage & Synchronization ---
 */

// Fetches all entries from browser storage (which syncs via Firefox Sync)
async function loadEntries() {
    try {
        const result = await browser.storage.sync.get(ENTRIES_KEY);
        // Ensure result.entries is an array, defaulting to empty array
        allEntries = Array.isArray(result[ENTRIES_KEY]) ? result[ENTRIES_KEY] : [];
        
        // Reset form state on load
        resetForm();

        // After loading, render the list, the filtering tags, and the suggested tags
        renderEntries(allEntries);
        renderAvailableTags(allEntries); // For filtering section
        renderSuggestedTags(allEntries); // For form selection section
        renderTagManagement(allEntries); // For global rename/delete section
    } catch (error) {
        console.error("Error loading entries from storage:", error);
    }
}

// Saves the current state of allEntries back to storage
async function saveEntries() {
    try {
        await browser.storage.sync.set({ [ENTRIES_KEY]: allEntries });
        return true;
    } catch (error) {
        console.error("Error saving entries to storage:", error);
        return false;
    }
}


/**
 * --- Conflict Detection ---
 */

// Checks if a new trigger conflicts with an existing one,
// including prefix conflicts that cause masking.
function checkTriggerConflict(newTrigger, currentId) {
    const trimmedNewTrigger = newTrigger.trim();
    prefixConflictType = null;
    conflictingTrigger = null;

    // Filter out the entry currently being edited
    const entriesToCheck = allEntries.filter(entry => 
        (currentId === null || entry.id !== parseInt(currentId))
    );

    for (const entry of entriesToCheck) {
        const existingTrigger = entry.trigger.trim();

        // 1. Exact Match (Standard Conflict)
        if (trimmedNewTrigger === existingTrigger) {
            prefixConflictType = 'Exact Match';
            conflictingTrigger = existingTrigger;
            return true;
        }

        // 2. New Trigger is a Masker (Prefix of existing trigger)
        if (existingTrigger.startsWith(trimmedNewTrigger)) {
            prefixConflictType = 'Masker';
            conflictingTrigger = existingTrigger;
            return true;
        }
        
        // 3. New Trigger is Masked (Is prefixed by an existing trigger)
        if (trimmedNewTrigger.startsWith(existingTrigger)) {
            prefixConflictType = 'Masked';
            conflictingTrigger = existingTrigger;
            return true;
        }
    }
    return false;
}

// Event listener for the trigger field to check for conflicts as the user types
function handleTriggerInput() {
    const triggerField = document.getElementById('trigger');
    const conflictStatus = document.getElementById('conflict-status');
    const currentId = document.getElementById('entry-id').value || null;
    const trigger = triggerField.value.trim();
    
    // Clear previous status
    conflictStatus.textContent = '';
    prefixConflictType = null;
    conflictingTrigger = null;

    if (trigger) {
        if (checkTriggerConflict(trigger, currentId)) {
            let message = '';
            
            switch (prefixConflictType) {
                case 'Exact Match':
                    message = `Warning: "${trigger}" is already used. Saving this will overwrite the previous trigger.`;
                    break;
                case 'Masker':
                    message = `🚨 Critical Warning: "${trigger}" is a prefix of the existing trigger "${conflictingTrigger}". Saving this entry will **MASK** the longer entry, making it impossible to use.`;
                    break;
                case 'Masked':
                    message = `Warning: "${trigger}" starts with the existing trigger "${conflictingTrigger}". When typing, the shorter trigger will execute first, potentially causing issues.`;
                    break;
            }
            
            conflictStatus.textContent = message;
            // Use a stronger color for critical masking conflicts
            conflictStatus.style.color = (prefixConflictType === 'Masker' ? '#ff0000' : 'orange');
        }
    }
}


/**
 * --- Tag Selection & Filtering Logic ---
 */

// Clears the selectedEntryTags set and resets their visual state in the form
function resetSuggestedTagsSelection() {
    selectedEntryTags.clear();
    // Deselect all pills visually
    document.querySelectorAll('#suggested-tags-selection .tag-pill').forEach(pill => {
        pill.style.backgroundColor = '#e0f7fa';
        pill.style.color = '#006064';
    });
}

// Renders tags as clickable pills in the ADD/EDIT form section for SELECTION
function renderSuggestedTags(entries) {
    const tagSet = new Set();
    entries.forEach(entry => {
        entry.tags.forEach(tag => tagSet.add(tag));
    });

    const tagsContainer = document.getElementById('suggested-tags-selection');
    tagsContainer.innerHTML = ''; // Clear old tags

    if (tagSet.size === 0) {
        tagsContainer.innerHTML = '<em>No tags have been added yet.</em>';
        return;
    }

    const sortedTags = Array.from(tagSet).sort();

    sortedTags.forEach(tag => {
        const tagPill = document.createElement('span');
        tagPill.className = 'tag-pill';
        tagPill.textContent = tag;
        tagPill.style.cursor = 'pointer';
        tagPill.dataset.tag = tag;
        
        tagPill.onclick = () => toggleSuggestedTag(tag, tagPill); 
        tagsContainer.appendChild(tagPill);
    });
    
    // Ensure any tags in selectedEntryTags (from edit mode) are marked
    selectedEntryTags.forEach(tag => {
        const pill = tagsContainer.querySelector(`[data-tag="${tag}"]`);
        if (pill) {
             pill.style.backgroundColor = '#006064';
             pill.style.color = 'white';
        }
    });
}

// Handles the clicking of a suggested tag pill to toggle it for the new/edit entry
function toggleSuggestedTag(tag, element) {
    if (selectedEntryTags.has(tag)) {
        selectedEntryTags.delete(tag);
        element.style.backgroundColor = '#e0f7fa'; // Deselect
        element.style.color = '#006064';
    } else {
        selectedEntryTags.add(tag);
        element.style.backgroundColor = '#006064'; // Select
        element.style.color = 'white';
    }
}

// Renders tags as clickable pills in the FILTERING section
function renderAvailableTags(entries) {
    const tagSet = new Set();
    entries.forEach(entry => {
        entry.tags.forEach(tag => tagSet.add(tag));
    });

    const tagsContainer = document.getElementById('all-available-tags');
    tagsContainer.innerHTML = ''; // Clear old tags

    if (tagSet.size === 0) {
        tagsContainer.innerHTML = '<em>No tags have been added yet.</em>';
        return;
    }

    const sortedTags = Array.from(tagSet).sort();
    
    sortedTags.forEach(tag => {
        const tagPill = document.createElement('span');
        tagPill.className = 'tag-pill';
        tagPill.textContent = tag;
        tagPill.style.cursor = 'pointer';
        tagPill.dataset.tag = tag;
        
        tagPill.onclick = () => toggleTagFilter(tag, tagPill);
        
        // Apply filter visual state
        if (selectedFilterTags.has(tag)) {
            tagPill.style.backgroundColor = '#006064';
            tagPill.style.color = 'white';
        }
        
        tagsContainer.appendChild(tagPill);
    });
}

// Handles the clicking of a tag pill to toggle it as a FILTER
function toggleTagFilter(tag, element) {
    if (selectedFilterTags.has(tag)) {
        selectedFilterTags.delete(tag);
        element.style.backgroundColor = '#e0f7fa'; // Deselect
        element.style.color = '#006064';
    } else {
        selectedFilterTags.add(tag);
        element.style.backgroundColor = '#006064'; // Select
        element.style.color = 'white';
    }
    applyFilters();
}

// Applies the current set of selected tags to the entries list
function applyFilters() {
    let filteredEntries = allEntries;

    if (selectedFilterTags.size > 0) {
        // Filter: Keep entry only if ALL selected tags are present in its tags array
        filteredEntries = allEntries.filter(entry => {
            return [...selectedFilterTags].every(filterTag => entry.tags.includes(filterTag));
        });
    }
    
    // Re-render the table with the results
    renderEntries(filteredEntries);
}

/**
 * --- Global Tag Management Logic (Rename and Delete) ---
 */

// Renders the list of unique tags with options to rename and DELETE them
function renderTagManagement(entries) {
    const tagSet = new Set();
    entries.forEach(entry => {
        entry.tags.forEach(tag => tagSet.add(tag));
    });

    const tagsContainer = document.getElementById('tag-management-container');
    tagsContainer.innerHTML = ''; 

    if (tagSet.size === 0) {
        tagsContainer.innerHTML = '<em>No tags found yet.</em>';
        return;
    }

    const sortedTags = Array.from(tagSet).sort();
    
    // Create a simple list structure for management
    const ul = document.createElement('ul');
    ul.style.listStyleType = 'none';
    ul.style.paddingLeft = '0';
    
    sortedTags.forEach(tag => {
        const li = document.createElement('li');
        li.style.marginBottom = '10px';
        li.style.borderBottom = '1px dotted #eee';
        li.style.paddingBottom = '5px';
        li.dataset.tag = tag;
        
        // Display mode elements
        li.innerHTML = `
            <span class="tag-pill" style="margin-right: 15px;">${tag}</span>
            <button class="edit-tag-btn" data-tag="${tag}" style="margin-right: 5px;">Rename</button>
            <button class="delete-tag-btn" data-tag="${tag}" style="background-color: #dc3545;">Delete</button>
            <span class="rename-message" style="margin-left: 10px; color: green;"></span>
        `;
        
        // Edit mode elements (hidden initially)
        li.innerHTML += `
            <div class="rename-input-group" style="display:none; margin-top: 5px;">
                <input type="text" value="${tag}" class="new-tag-input" data-old-tag="${tag}" style="width: 150px; margin-right: 5px;" autocomplete="off" />
                <button class="save-tag-btn" data-old-tag="${tag}">Save New Name</button>
                <button class="cancel-tag-btn" data-old-tag="${tag}" style="background-color: #6c757d;">Cancel</button>
            </div>
        `;
        
        ul.appendChild(li);
    });
    tagsContainer.appendChild(ul);
    
    // Attach event listeners for the buttons
    document.querySelectorAll('.edit-tag-btn').forEach(btn => {
        btn.onclick = (e) => startRenameTag(e.target.dataset.tag);
    });
    document.querySelectorAll('.save-tag-btn').forEach(btn => {
        btn.onclick = (e) => {
            const oldTag = e.target.dataset.oldTag;
            const input = document.querySelector(`.new-tag-input[data-old-tag="${oldTag}"]`);
            applyRenameTag(oldTag, input.value.trim().toLowerCase());
        };
    });
    document.querySelectorAll('.cancel-tag-btn').forEach(btn => {
        btn.onclick = (e) => startRenameTag(e.target.dataset.oldTag); // Reverts to display mode
    });
    document.querySelectorAll('.delete-tag-btn').forEach(btn => {
        btn.onclick = (e) => deleteTagGlobally(e.target.dataset.tag);
    });
}

// Toggles the UI for a specific tag between display and edit modes
function startRenameTag(tag) {
    const li = document.querySelector(`#tag-management-container li[data-tag="${tag}"]`);
    const isEditing = li.querySelector('.rename-input-group').style.display !== 'none';
    
    if (isEditing) {
        // Switch back to display mode
        li.querySelector('.rename-input-group').style.display = 'none';
        li.querySelector('.tag-pill').style.display = 'inline-block';
        li.querySelector('.edit-tag-btn').style.display = 'inline-block';
        li.querySelector('.delete-tag-btn').style.display = 'inline-block'; // Show delete button again
    } else {
        // Switch to edit mode
        li.querySelector('.rename-input-group').style.display = 'inline-block';
        li.querySelector('.tag-pill').style.display = 'none';
        li.querySelector('.edit-tag-btn').style.display = 'none';
        li.querySelector('.delete-tag-btn').style.display = 'none'; // Hide delete button during edit
        li.querySelector('.new-tag-input').focus();
        li.querySelector('.new-tag-input').select();
    }
    li.querySelector('.rename-message').textContent = '';
}

// Core logic to rename the tag across all entries
async function applyRenameTag(oldTag, newTag) {
    const li = document.querySelector(`#tag-management-container li[data-tag="${oldTag}"]`);
    const messageElement = li.querySelector('.rename-message');
    
    messageElement.textContent = '';
    
    if (oldTag === newTag) {
        startRenameTag(oldTag);
        return; 
    }
    
    // Check if the new tag already exists (prevent merging or conflict)
    if (allEntries.some(entry => entry.tags.includes(newTag))) {
        messageElement.textContent = `Error: Tag "${newTag}" already exists. Cannot rename to an existing tag.`;
        messageElement.style.color = 'red';
        return;
    }
    
    let renameCount = 0;

    // Iterate through all entries and replace the tag
    allEntries.forEach(entry => {
        const index = entry.tags.indexOf(oldTag);
        if (index !== -1) {
            entry.tags[index] = newTag;
            renameCount++;
        }
    });

    const success = await saveEntries();

    if (success) {
        // After saving, reload everything to update all sections
        loadEntries(); 
        
        messageElement.textContent = `Tag renamed successfully across ${renameCount} entries!`;
        messageElement.style.color = 'green';
    } else {
        messageElement.textContent = 'Failed to rename tag.';
        messageElement.style.color = 'red';
    }
}

// Function to delete a tag globally
async function deleteTagGlobally(tagToDelete) {
    const confirmation = confirm(`Are you sure you want to permanently delete the tag "${tagToDelete}" from ALL snippets?`);
    if (!confirmation) {
        return;
    }
    
    const li = document.querySelector(`#tag-management-container li[data-tag="${tagToDelete}"]`);
    const messageElement = li.querySelector('.rename-message');
    
    let deleteCount = 0;

    // Iterate through all entries and remove the tag
    allEntries.forEach(entry => {
        const initialLength = entry.tags.length;
        // Filter out the tagToDelete
        entry.tags = entry.tags.filter(tag => tag !== tagToDelete);
        
        if (entry.tags.length < initialLength) {
            deleteCount++;
        }
    });

    const success = await saveEntries();

    if (success) {
        // After saving, reload everything to update all sections
        loadEntries(); 
        
        console.log(`Tag "${tagToDelete}" successfully deleted from ${deleteCount} entries.`);
    } else {
        messageElement.textContent = 'Failed to delete tag.';
        messageElement.style.color = 'red';
    }
}


/**
 * --- Rendering and Form State Management ---
 */

// Renders the list of entries (table rows)
function renderEntries(entriesToRender) {
    const entriesBody = document.getElementById('entries-body');
    entriesBody.innerHTML = ''; // Clear existing rows

    if (entriesToRender.length === 0) {
        entriesBody.innerHTML = '<tr><td colspan="4">No snippets found. Add a new one above, or clear your filters.</td></tr>';
        return;
    }

    entriesToRender.forEach(entry => {
        const row = entriesBody.insertRow();
        row.dataset.id = entry.id;

        // 1. Trigger
        row.insertCell().textContent = entry.trigger;

        // 2. Tags
        const tagsCell = row.insertCell();
        tagsCell.innerHTML = entry.tags.map(tag => `<span class="tag-pill">${tag}</span>`).join(' ');

        // 3. Replacement Preview
        const preview = entry.replacement.replace(/\n/g, ' ↵ ').substring(0, 50);
        row.insertCell().textContent = preview + (entry.replacement.length > 50 ? '...' : '');

        // 4. Actions
        const actionsCell = row.insertCell();
        
        const editBtn = document.createElement('button');
        editBtn.textContent = 'Edit';
        editBtn.style.backgroundColor = '#17a2b8';
        editBtn.style.marginRight = '5px';
        editBtn.onclick = () => startEditEntry(entry.id);
        actionsCell.appendChild(editBtn);
        
        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = 'Delete';
        deleteBtn.style.backgroundColor = '#dc3545';
        deleteBtn.onclick = () => deleteEntry(entry.id);
        actionsCell.appendChild(deleteBtn);
    });
}

// Resets the form to "Add New Snippet" mode
function resetForm() {
    document.getElementById('add-entry-form').reset();
    document.getElementById('entry-id').value = '';
    document.getElementById('form-heading').textContent = '➕ Add New Snippet';
    document.getElementById('save-button').textContent = 'Save Snippet';
    document.getElementById('cancel-edit-button').style.display = 'none';
    document.getElementById('save-status').textContent = '';
    document.getElementById('conflict-status').textContent = '';
    
    resetSuggestedTagsSelection();
}

// Pre-fills the form with data from the entry being edited
function startEditEntry(idToEdit) {
    const entry = allEntries.find(e => e.id === idToEdit);
    if (!entry) return;

    resetSuggestedTagsSelection();
    
    // 1. Set the hidden ID field
    document.getElementById('entry-id').value = entry.id;
    
    // 2. Pre-fill the visible fields
    document.getElementById('trigger').value = entry.trigger;
    document.getElementById('replacement').value = entry.replacement;
    document.getElementById('tags').value = ''; // Clear manual tag input for edit mode
    
    // 3. Mark existing tags in the suggested-tags-selection area
    entry.tags.forEach(tag => {
        selectedEntryTags.add(tag);
    });
    // Re-render suggestions to apply visual selection marks
    renderSuggestedTags(allEntries); 
    
    // 4. Update the form UI for editing mode
    document.getElementById('form-heading').textContent = `✏️ Edit Snippet: ${entry.trigger}`;
    document.getElementById('save-button').textContent = 'Update Snippet';
    document.getElementById('cancel-edit-button').style.display = 'inline-block';
    
    window.scrollTo(0, 0);
    handleTriggerInput();
}


/**
 * --- CRUD Operations ---
 */

// Handles the form submission for both adding and updating entries
async function handleAddEntry(event) {
    event.preventDefault();
    
    const trigger = document.getElementById('trigger').value.trim();
    const replacement = document.getElementById('replacement').value.trim();
    const tagsInput = document.getElementById('tags').value;
    const entryId = document.getElementById('entry-id').value;
    const saveStatus = document.getElementById('save-status');

    if (!trigger || !replacement) {
        saveStatus.textContent = 'Trigger and Replacement fields are required.';
        saveStatus.style.color = 'red';
        return;
    }
    
    // --- CONFLICT CHECK AND CONFIRMATION ---
    if (checkTriggerConflict(trigger, entryId ? parseInt(entryId) : null)) {
        let confirmMessage = document.getElementById('conflict-status').textContent + 
                             "\n\nDo you still wish to save/update this entry?";
                             
        if (!confirm(confirmMessage)) {
             return;
        }
    }
    
    // --- TAG MERGE LOGIC ---
    // 1. Process manually typed tags
    const manualTags = tagsInput
        .split(',')
        .map(tag => tag.trim().toLowerCase())
        .filter(t => t);
        
    // 2. Combine with selected suggested tags (using a Set for unique values)
    const finalTagsSet = new Set([...selectedEntryTags, ...manualTags]);
    const tags = Array.from(finalTagsSet);

    if (entryId) {
        // --- EDIT/UPDATE MODE ---
        const index = allEntries.findIndex(e => e.id === parseInt(entryId));
        if (index > -1) {
            allEntries[index] = { 
                ...allEntries[index],
                trigger: trigger,
                replacement: replacement,
                tags: tags
            };
        }
    } else {
        // --- ADD MODE ---
        const newEntry = {
            id: Date.now(),
            trigger: trigger,
            replacement: replacement,
            tags: tags
        };
        allEntries.push(newEntry);
    }
    
    const success = await saveEntries();

    if (success) {
        saveStatus.textContent = entryId ? 'Snippet updated successfully!' : 'Snippet saved successfully!';
        saveStatus.style.color = 'green';
        
        resetForm();
        loadEntries();
    } else {
        saveStatus.textContent = 'Failed to save/update snippet.';
        saveStatus.style.color = 'red';
    }
    setTimeout(() => saveStatus.textContent = '', 3000);
}

// Finds and removes an entry by ID
async function deleteEntry(idToDelete) {
    const confirmation = confirm("Are you sure you want to delete this snippet?");
    if (!confirmation) {
        return;
    }

    allEntries = allEntries.filter(entry => entry.id !== idToDelete);

    const success = await saveEntries();
    if (success) {
        loadEntries();
    }
}


/**
 * --- Initialization ---
 */

document.addEventListener('DOMContentLoaded', () => {
    // Main form submission handler for both ADD and UPDATE
    document.getElementById('add-entry-form').addEventListener('submit', handleAddEntry);
    
    // Conflict detection listener
    document.getElementById('trigger').addEventListener('input', handleTriggerInput);
    
    // Cancel button handler
    document.getElementById('cancel-edit-button').addEventListener('click', resetForm);
    
    // Load existing data when the options page opens
    loadEntries();
});

// Optional: Listen for external storage changes (e.g., another device synced data)
browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync' && changes[ENTRIES_KEY]) {
        console.log("Storage changed externally. Reloading entries.");
        loadEntries();
    }
});