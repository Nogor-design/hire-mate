const { EventEmitter } = require('events');

const eventBus = new EventEmitter();
eventBus.setMaxListeners(20);

// Event names
const Events = {
  STUDENT_REGISTERED: 'student.registered',
  APPLICATION_CREATED: 'application.created',
  APPLICATION_AI_REVIEWED: 'application.aiReviewed',
  TASK_ASSIGNED: 'task.assigned',
  TASK_SUBMITTED: 'task.submitted',
  INTERVIEW_SCHEDULED: 'interview.scheduled',
  APPLICATION_DECIDED: 'application.decided',
};

module.exports = { eventBus, Events };
