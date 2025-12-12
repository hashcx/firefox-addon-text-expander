// content-script.js

// The key under which the data is stored in browser.storage.sync
const ENTRIES_KEY = 'entries';

// Function to asynchronously fetch entries from storage
async function getEntries() {
    try {
        const result = await browser.storage.sync.get(ENTRIES_KEY);
        // Ensure we return an array, even if storage is empty
        return Array.isArray(result[ENTRIES_KEY]) ? result[ENTRIES_KEY] : [];
    } catch (error) {
        console.error("Text Expander: Failed to load entries for content script.", error);
        return [];
    }
}

// Function to handle the text replacement logic
async function handleInput(event) {
    const element = event.target;
    
    // 1. Check if the element is an editable field:
    //    - Standard <input> or <textarea>
    //    - Or a <div>/other element with contenteditable=true
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
        // Standard input/textarea uses .value and selectionStart/selectionEnd
        const cursorPosition = element.selectionStart;
        const currentText = element.value;
        const textBeforeCursor = currentText.substring(0, cursorPosition);
        
        // Check against entries
        await checkAndReplace(element, textBeforeCursor, currentText, cursorPosition);
        
    } else if (element.isContentEditable) {
        // Content editable areas are harder; we'll use a simpler text check
        // NOTE: Full text manipulation in contenteditable is complex due to HTML structure.
        // This is a simplified approach, focused on replacing text at the end.
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const textNode = range.startContainer;
            
            // We only proceed if the cursor is inside a simple text node
            if (textNode && textNode.nodeType === Node.TEXT_NODE) {
                const textBeforeCursor = textNode.textContent.substring(0, range.startOffset);
                await checkAndReplaceContentEditable(element, textNode, textBeforeCursor);
            }
        }
    }
}

// Core logic for standard input/textarea elements
async function checkAndReplace(element, textBeforeCursor, fullText, cursorPosition) {
    const entries = await getEntries();
    
    // Iterate through triggers and check for a match at the end of the text before the cursor
    for (const entry of entries) {
        if (textBeforeCursor.endsWith(entry.trigger)) {
            const triggerLength = entry.trigger.length;

            // Calculate the new text: (Text before trigger) + (Replacement Text) + (Text after cursor)
            const newTextBeforeTrigger = textBeforeCursor.substring(0, textBeforeCursor.length - triggerLength);
            const newText = newTextBeforeTrigger + entry.replacement + fullText.substring(cursorPosition);
            
            // Update the element's value
            element.value = newText;
            
            // Calculate the new cursor position
            const newCursorPosition = newTextBeforeTrigger.length + entry.replacement.length;
            
            // Set the cursor position to the end of the newly inserted text
            element.selectionStart = newCursorPosition;
            element.selectionEnd = newCursorPosition;

            // Stop immediately after the first match
            return;
        }
    }
}

// Simplified core logic for contenteditable elements
async function checkAndReplaceContentEditable(editableElement, textNode, textBeforeCursor) {
    const entries = await getEntries();

    for (const entry of entries) {
        if (textBeforeCursor.endsWith(entry.trigger)) {
            const triggerLength = entry.trigger.length;
            
            // Get the text before the trigger
            const textToKeep = textBeforeCursor.substring(0, textBeforeCursor.length - triggerLength);
            
            // Create the new text for the text node
            const newTextContent = textToKeep + entry.replacement + textNode.textContent.substring(textBeforeCursor.length);
            
            // Update the text node's content
            textNode.textContent = newTextContent;

            // Restore the cursor position to the end of the replacement text
            const newCursorPosition = textToKeep.length + entry.replacement.length;
            const range = document.createRange();
            const selection = window.getSelection();
            
            range.setStart(textNode, newCursorPosition);
            range.collapse(true); // Collapse range to a point
            
            selection.removeAllRanges();
            selection.addRange(range);

            return;
        }
    }
}


// Listen for input events on the entire document (will bubble up from text fields)
document.addEventListener('input', handleInput);

// Optional: You may also need to listen for keyup or keydown in some complex editors
// but 'input' is generally sufficient for basic text entry.
// document.addEventListener('keyup', handleInput);