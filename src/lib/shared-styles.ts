import { css } from 'lit';

/**
 * What every component's shadow root needs. The components keep the look they had, which is the
 * one of Bootstrap 4, without its stylesheet: font and text color come from the page.
 */
export const sharedStyles = css`
    :host {
        display: block;
    }

    :host([hidden]) {
        display: none;
    }

    *,
    *::before,
    *::after {
        box-sizing: border-box;
    }

    svg {
        display: block;
    }

    button {
        font: inherit;
        cursor: pointer;
    }

    :focus-visible {
        outline: 2px solid var(--notif-focus-color, currentColor);
        outline-offset: 2px;
    }

    .visually-hidden {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
        border: 0;
    }
`;

/** For the body of a notification in the flow of the page: nothing in it lies over what is beside. */
export const bodyStyles = css`
    /* The padding is room for the outline of a link at the edge */
    .body {
        display: block;
        overflow-x: clip;
        padding-inline: 4px;
        margin-inline: -4px;
    }

    /* Holds an image or a table that floats and is taller than the text */
    .body::after {
        content: '';
        display: block;
        clear: both;
    }

    .body img {
        max-inline-size: 100%;
    }

    .body pre {
        overflow-x: auto;
    }

    /* The page can have a fixed line height, which large text would leave */
    .body :is(big, font, [style*='font-size']) {
        line-height: 1.5;
    }
`;
