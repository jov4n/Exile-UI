const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const GITHUB_REPO = 'Lailloken/Lailloken-UI';
const BRANCH = 'main';
const BASE_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/${BRANCH}`;
// Create a 'data' directory at the root of the electron project to store downloaded files
const DATA_DIR = path.join(__dirname, '..', 'data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}

async function getTreeData(version, poeVersion = '') {
  const poeVersionStr = poeVersion ? ` ${poeVersion}` : '';
  const fileName = `[leveltracker] tree${poeVersionStr} ${version}.json`;
  const filePath = path.join(DATA_DIR, fileName);
  const url = `${BASE_URL}/data/global/${encodeURIComponent(fileName)}`;

  // Check if we already have the file locally
  if (fs.existsSync(filePath)) {
    console.log(`Loading tree data from local cache: ${filePath}`);
    const localData = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(localData);
  }

  // If not, download it
  console.log(`Downloading tree data from: ${url}`);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch tree data: ${response.statusText}`);
    }
    const data = await response.json();

    // Cache it locally for next time
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    console.log(`Successfully downloaded and cached tree data to: ${filePath}`);

    return data;
  } catch (error) {
    console.error('Error fetching skill tree data:', error);
    return null;
  }
}

module.exports = { getTreeData };
