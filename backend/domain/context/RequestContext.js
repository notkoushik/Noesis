export class RequestContext {
  constructor({ userId, requestId = null, logger = console, timestamp = Date.now() }) {
    this.userId = userId;
    this.requestId = requestId;
    this.logger = logger;
    this.timestamp = timestamp;
  }
}
