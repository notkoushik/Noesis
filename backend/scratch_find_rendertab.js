import fs from 'fs';
const content = fs.readFileSync('../frontend/src/App.jsx', 'utf8');
const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('triggerAIExplain') || line.includes('onAIExplain')) {
    console.log(`${idx + 1}: ${line.trim()}`);
  }
});
