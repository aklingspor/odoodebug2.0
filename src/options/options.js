const THEMES = [
  { id: 'monkey', name: 'Monkey' },
  { id: 'cat', name: 'Cat' },
  { id: 'bird', name: 'Bird' },
  { id: 'person', name: 'Person' },
  { id: 'angry', name: 'Smiley' },
  { id: 'color', name: 'Dots' },
  { id: 'plant', name: 'Plant' },
  { id: 'christmas', name: 'Christmas' },
  { id: 'fish', name: 'Fish' },
  { id: 'ninja', name: 'Ninja' }
];

const grid = document.getElementById('theme-grid');
const status = document.getElementById('status');
let selected = 'monkey';

// Render theme options
THEMES.forEach(({ id, name }) => {
  const div = document.createElement('div');
  div.className = 'theme-option';
  div.dataset.id = id;
  div.innerHTML = `
    <img src="/src/icons/${id}debug.png" alt="${name}">
    <div class="theme-name">${name}</div>
  `;
  div.onclick = () => {
    selected = id;
    document.querySelectorAll('.theme-option').forEach(el => 
      el.classList.toggle('selected', el.dataset.id === id)
    );
  };
  grid.appendChild(div);
});

// Load saved theme
chrome.storage.sync.get('themeId', ({ themeId }) => {
  selected = themeId || 'monkey';
  document.querySelector(`[data-id="${selected}"]`)?.classList.add('selected');
});

// Load shortcuts
chrome.commands.getAll().then(commands => {
  const map = {
    '_execute_action': 'shortcut-toggle',
    'set_mode_normal': 'shortcut-normal',
    'set_mode_debug': 'shortcut-debug',
    'set_mode_assets': 'shortcut-assets'
  };
  commands.forEach(cmd => {
    const el = document.getElementById(map[cmd.name]);
    if (el) el.textContent = cmd.shortcut || 'Not set';
  });
});

// Save button
document.getElementById('save').onclick = () => {
  chrome.storage.sync.set({ themeId: selected }, () => {
    status.classList.add('visible');
    setTimeout(() => status.classList.remove('visible'), 2000);
  });
};

// Shortcuts button
document.getElementById('configure-shortcuts').onclick = () => {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
};
