async function test() {
  const credentials = {
    email: 'qa_homework_tutor@local',
    password: 'homeworkPassword123!',
    name: 'QA Homework Tutor'
  };

  // Login
  const loginRes = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: credentials.email, password: credentials.password })
  });

  const cookies = loginRes.headers.get('set-cookie');
  console.log('Login status:', loginRes.status);

  // Fetch concepts first
  const conceptRes = await fetch('http://localhost:5000/api/tutor/concepts?book_id=book_1783939376529', {
    headers: { 'Cookie': cookies }
  });
  const data = await conceptRes.json();
  const conceptId = data.concepts[0].id;
  console.log('Selected concept ID:', conceptId);

  // POST Create Assignment
  const assignRes = await fetch('http://localhost:5000/api/tutor/assignments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookies
    },
    body: JSON.stringify({
      title: 'Recall Challenge: Prerequisite foundations',
      bookId: 'book_1783939376529',
      conceptIds: [conceptId],
      dueDate: '2026-12-31T23:59:59.000Z'
    })
  });

  console.log('Assign status:', assignRes.status);
  const resText = await assignRes.text();
  console.log('Assign body:', resText);
}

test();
