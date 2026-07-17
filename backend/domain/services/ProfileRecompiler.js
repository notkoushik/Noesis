export class ProfileRecompiler {
  constructor({ profileCompiler }) {
    this.profileCompiler = profileCompiler;
    this.pending = new Set();
  }

  schedule(userId, bookId, reason = 'activity') {
    const key = `${userId}:${bookId}`;
    if (this.pending.has(key)) return;
    this.pending.add(key);
    setImmediate(async () => {
      try { await this.profileCompiler.compile(userId, bookId); }
      catch (error) { console.warn(`Student profile recompilation failed (${reason}):`, error.message); }
      finally { this.pending.delete(key); }
    });
  }

  compileNow(userId, bookId) { return this.profileCompiler.compile(userId, bookId); }
}

export default ProfileRecompiler;
