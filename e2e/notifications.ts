/** Notifications as `/NotificationPortlet/api/v2/notifications` answers them. */
export const UNREAD = {
    id: 'parking01',
    source: 'Demo Service',
    title: 'Bike ticket <issued>',
    url: 'https://library.example/parking',
    linkText: 'Pay the fee',
    priority: 3,
    body: 'Your bike must be <strong>registered</strong>.',
    // 9 August 2011, noon in UTC
    dueDate: { time: Date.UTC(2011, 7, 9, 12) },
    attributes: { READ: ['false'], category: ['Parking', 'Fees'] },
};

export const READ = {
    id: 'book01',
    source: 'Library',
    title: 'Book available',
    url: 'https://library.example/book',
    priority: 3,
    body: 'Pick it up at the desk.',
    // 3 February 2099, noon in UTC
    dueDate: { time: Date.UTC(2099, 1, 3, 12) },
    attributes: { READ: ['true'] },
};

/** The API marks it as read, then sends the browser on to its address. */
export const REDIRECTING = {
    ...UNREAD,
    id: 'room01',
    title: 'Room available',
    availableActions: [
        {
            id: 'MarkAsReadAndRedirectAction',
            label: 'Mark as read',
            apiUrl: '/NotificationPortlet/api/v2/action/read/room01',
        },
    ],
};

/** Asks for an answer before it closes. */
export const QUESTION = {
    id: 'terms01',
    source: 'Registrar',
    title: 'Accept the terms',
    body: '<label><input type="checkbox" name="agree" value="yes" checked> I agree</label>',
    attributes: {},
    availableActions: [
        { id: 'accept', label: 'Accept', apiUrl: '/answer/accept' },
        { id: 'decline', label: 'Decline', apiUrl: '/answer/decline' },
    ],
};
