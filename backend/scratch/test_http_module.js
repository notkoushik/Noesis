import http from 'http';

http.get('http://127.0.0.1:8000/health', (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => console.log('HTTP Module Success:', data));
}).on('error', (err) => console.error('HTTP Module Fail:', err));
