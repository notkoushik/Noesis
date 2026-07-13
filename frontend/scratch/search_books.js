import fs from 'fs';

const content = fs.readFileSync('e:/Update_myself/Probability_and_statics/frontend/src/App.jsx', 'utf8');

const regex = /books/gi;
let match;
const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('books')) {
    console.log(`${idx + 1}: ${line.trim()}`);
  }
});
