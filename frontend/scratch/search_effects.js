import fs from 'fs';

const content = fs.readFileSync('e:/Update_myself/Probability_and_statics/frontend/src/App.jsx', 'utf8');

const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('useEffect') || line.includes('appMode')) {
    console.log(`${idx + 1}: ${line.trim()}`);
  }
});
