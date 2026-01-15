// Themes
const THEMES = [
  { id: 'monkey', name: 'Monkey' },
  { id: 'cat', name: 'Cat' },
  { id: 'bird', name: 'Bird' },
  { id: 'person', name: 'Person' }
];

const themeGrid = document.getElementById('theme-grid');
const saveButton = document.getElementById('save');
const statusDiv = document.getElementById('status');
const configureShortcutsBtn = document.getElementById('configure-shortcuts');

// Shortcut Elements
const shortcutEls = {
  '_execute_action': document.getElementById('shortcut-toggle'),
  'set_mode_normal': document.getElementById('shortcut-normal'),
  'set_mode_debug': document.getElementById('shortcut-debug'),
  'set_mode_assets': document.getElementById('shortcut-assets')
};

let selectedThemeId = 'monkey';

function renderThemes() {
  themeGrid.innerHTML = '';
  THEMES.forEach(theme => {
    const div = document.createElement('div');
    div.className = `theme-option ${theme.id === selectedThemeId ? 'selected' : ''}`;
    div.dataset.id = theme.id;
    
    // Preview image (using the debug/normal version as a preview)
    const img = document.createElement('img');
    // Use absolute path from root
    img.src = `/src/icons/${theme.id}debug.png`;
    img.alt = theme.name;
    
    const name = document.createElement('div');
    name.className = 'theme-name';
    name.textContent = theme.name;
    
    div.appendChild(img);
    div.appendChild(name);
    
    div.addEventListener('click', () => {
      selectedThemeId = theme.id;
      updateSelection();
    });
    
    themeGrid.appendChild(div);
  });
}

function updateSelection() {
  const options = document.querySelectorAll('.theme-option');
  options.forEach(opt => {
    if (opt.dataset.id === selectedThemeId) {
      opt.classList.add('selected');
    } else {
      opt.classList.remove('selected');
    }
  });
}

async function loadShortcuts() {
  const commands = await chrome.commands.getAll();
  
  commands.forEach(cmd => {
    const el = shortcutEls[cmd.name];
    if (el) {
      el.textContent = cmd.shortcut || 'Not set';
    }
  });
}

// Load settings
chrome.storage.sync.get('themeId', (data) => {
  if (data.themeId) {
    selectedThemeId = data.themeId;
  }
  renderThemes();
});

// Load shortcuts
loadShortcuts();

// Save settings
saveButton.addEventListener('click', () => {
  chrome.storage.sync.set({ themeId: selectedThemeId }, () => {
    statusDiv.classList.add('visible');
    setTimeout(() => {
      statusDiv.classList.remove('visible');
    }, 2000);
  });
});

// Configure shortcuts
configureShortcutsBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});
