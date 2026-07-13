import fs from 'fs';

const content = fs.readFileSync('e:/Update_myself/Probability_and_statics/frontend/src/index.css', 'utf8');

content.split('\n').forEach((line, idx) => {
  if (line.includes('child') || line.includes('workspace-item') || line.includes('workspace-dock')) {
    console.log(`${idx + 1}: ${line.trim()}`);
  }
});
