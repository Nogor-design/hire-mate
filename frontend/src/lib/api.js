const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export function getToken() {
 if (typeof window === 'undefined') return null;
 return localStorage.getItem('hm_token');
}

export function setToken(token) {
 localStorage.setItem('hm_token', token);
}

export function getUser() {
 if (typeof window === 'undefined') return null;
 try {
 return JSON.parse(localStorage.getItem('hm_user'));
 } catch {
 return null;
 }
}

export function setUser(user) {
 localStorage.setItem('hm_user', JSON.stringify(user));
}

export function logout() {
 localStorage.removeItem('hm_token');
 localStorage.removeItem('hm_user');
 window.location.href = '/login';
}

async function request(path, options = {}) {
  const token = getToken();
  const isNgrok = API_URL.includes('ngrok-free.dev') || API_URL.includes('ngrok.app');
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
  ...options,
  headers: {
   ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
   ...(isNgrok ? { 'ngrok-skip-browser-warning': 'true' } : {}),
   ...(token ? { Authorization: `Bearer ${token}` } : {}),
   ...options.headers,
   },
 });

 const raw = await res.text();
 let data = null;
 if (raw) {
  try {
   data = JSON.parse(raw);
  } catch {
   data = null;
  }
 }
 if (!data && !res.ok) {
  const err = new Error(`Backend returned non-JSON response (${res.status}). Check API URL/tunnel.`);
  err.status = res.status;
  err.payload = raw?.slice(0, 200) || null;
  throw err;
 }
 if (!data) data = {};
 if (!res.ok) {
 // Only redirect to login on 401 when we had a token (session expired); not on login/register 401
 if (res.status === 401 && token) logout();
 const err = new Error(data.error || 'Request failed');
 err.status = res.status;
 err.payload = data;
 throw err;
 }
 return data;
}

const api = {
 // Auth
 login: (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
 register: (email, name, password) => request('/auth/register', { method: 'POST', body: JSON.stringify({ email, name, password }) }),
 registerAdmin: (email, name, password, adminCode) => request('/auth/register-admin', { method: 'POST', body: JSON.stringify({ email, name, password, adminCode }) }),
 sendRegisterOtp: (payload) => request('/auth/send-register-otp', { method: 'POST', body: JSON.stringify(payload) }),
 verifyRegisterOtp: (email, otp) => request('/auth/verify-register-otp', { method: 'POST', body: JSON.stringify({ email, otp }) }),
 requestPasswordResetOtp: (email) => request('/auth/forgot-password/request-otp', { method: 'POST', body: JSON.stringify({ email }) }),
 resetPasswordWithOtp: (email, otp, newPassword) => request('/auth/forgot-password/reset', { method: 'POST', body: JSON.stringify({ email, otp, newPassword }) }),
 getMe: () => request('/auth/me'),

 // Positions
 getPositions: (status) => request(`/positions${status ? `?status=${status}` : ''}`),
 getAllPositions: () => request('/positions/all'),
 getPosition: (id) => request(`/positions/${id}`),
 createPosition: (data) => request('/positions', { method: 'POST', body: JSON.stringify(data) }),
 updatePosition: (id, data) => request(`/positions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
 deletePosition: (id) => request(`/positions/${id}`, { method: 'DELETE' }),

  // Applications
  getApplications: (jobId) => request(`/applications${jobId ? `?jobId=${jobId}` : ''}`),
  getApplicationStats: () => request('/applications/stats'),
  getApplication: (id) => request(`/applications/${id}`),
  createApplication: (data) => request('/applications', { method: 'POST', body: JSON.stringify(data) }),
  uploadResume: (file) => {
    const form = new FormData();
    form.append('resume', file);
    return request('/applications/upload-resume', { method: 'POST', body: form });
  },
  updateApplicationStatus: (id, status) => request(`/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  submitScreeningAnswers: (applicationId, answers) =>
    request(`/applications/${applicationId}/screening-answers`, { method: 'POST', body: JSON.stringify({ answers }) }),

 // Tasks
 getTasks: (jobId) => request(`/tasks${jobId ? `?jobId=${jobId}` : ''}`),
 createTask: (data) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
 assignTask: (id, studentIds) => request(`/tasks/${id}/assign`, { method: 'POST', body: JSON.stringify({ studentIds }) }),
 submitTask: (id, submissionLink) => request(`/tasks/${id}/submit`, { method: 'POST', body: JSON.stringify({ submissionLink }) }),
 getSubmissions: () => request('/tasks/submissions'),

 // Interviews
 getInterviews: (jobId) => request(`/interviews${jobId ? `?jobId=${jobId}` : ''}`),
 createInterview: (data) => request('/interviews', { method: 'POST', body: JSON.stringify(data) }),
 rescheduleInterview: (id, requestedAt) => request(`/interviews/${id}/reschedule`, { method: 'PATCH', body: JSON.stringify({ requestedAt }) }),
 updateInterviewStatus: (id, status) => request(`/interviews/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};

export default api;
