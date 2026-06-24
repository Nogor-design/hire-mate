const { google } = require('googleapis');
const {
    GOOGLE_CALENDAR_ID,
    GOOGLE_SERVICE_ACCOUNT_EMAIL,
    GOOGLE_PRIVATE_KEY,
} = require('../config/env');

function getCalendarClient() {
    if (!GOOGLE_SERVICE_ACCOUNT_EMAIL || !GOOGLE_PRIVATE_KEY) {
        return null;
    }

    const auth = new google.auth.JWT(
        GOOGLE_SERVICE_ACCOUNT_EMAIL,
        null,
        GOOGLE_PRIVATE_KEY,
        ['https://www.googleapis.com/auth/calendar']
    );

    return google.calendar({ version: 'v3', auth });
}

async function createCalendarEvent({ summary, description, startTime, durationMinutes, attendeeEmails }) {
    const calendar = getCalendarClient();

    if (!calendar) {
        console.warn('Google Calendar not configured — skipping event creation');
        return { id: `mock-event-${Date.now()}`, htmlLink: null, meetLink: null };
    }

    const start = new Date(startTime);
    const end = new Date(start.getTime() + durationMinutes * 60 * 1000);

    const event = {
        summary,
        description,
        start: { dateTime: start.toISOString(), timeZone: 'UTC' },
        end: { dateTime: end.toISOString(), timeZone: 'UTC' },
        attendees: attendeeEmails.map((email) => ({ email })),
        conferenceData: {
            createRequest: {
                requestId: `StringMetaverse-${Date.now()}`,
                conferenceSolutionKey: { type: 'hangoutsMeet' },
            },
        },
    };

    try {
        const res = await calendar.events.insert({
            calendarId: GOOGLE_CALENDAR_ID,
            resource: event,
            conferenceDataVersion: 1,
            sendUpdates: 'all',
        });

        return {
            id: res.data.id,
            htmlLink: res.data.htmlLink,
            meetLink: res.data.conferenceData?.entryPoints?.[0]?.uri || null,
        };
    } catch (err) {
        console.warn('Google Calendar event creation failed — using fallback event:', err?.message || err);
        return { id: `mock-event-${Date.now()}`, htmlLink: null, meetLink: null };
    }
}

async function updateCalendarEvent(eventId, { startTime, durationMinutes }) {
    const calendar = getCalendarClient();
    if (!calendar) return;

    const start = new Date(startTime);
    const end = new Date(start.getTime() + durationMinutes * 60 * 1000);

    try {
        await calendar.events.patch({
            calendarId: GOOGLE_CALENDAR_ID,
            eventId,
            resource: {
                start: { dateTime: start.toISOString(), timeZone: 'UTC' },
                end: { dateTime: end.toISOString(), timeZone: 'UTC' },
            },
            sendUpdates: 'all',
        });
    } catch (err) {
        console.warn('Google Calendar event update failed:', err?.message || err);
    }
}

module.exports = { createCalendarEvent, updateCalendarEvent };
