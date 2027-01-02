import { svg, type SVGTemplateResult } from 'lit';

/*
 * The components' own drawings, 16 units high. They take the color of the text around them
 * and are hidden from assistive technology, because text next to them says the same.
 */

function icon(shape: SVGTemplateResult, viewBox = '0 0 16 16'): SVGTemplateResult {
    return svg`<svg viewBox=${viewBox} fill="currentColor" aria-hidden="true">${shape}</svg>`;
}

export const bellIcon = icon(svg`
    <path d="M8 0a1.2 1.2 0 0 0-1.2 1.2v.6A5 5 0 0 0 3 6.7c0 3.2-.9 4.3-1.7 5.1-.7.8-.2 1.9.8 1.9h11.8c1 0 1.5-1.1.8-1.9C13.9 11 13 9.9 13 6.7a5 5 0 0 0-3.8-4.9v-.6A1.2 1.2 0 0 0 8 0Z" />
    <path d="M6 14.5a2 1.5 0 0 0 4 0Z" />
`);

export const commentIcon = icon(svg`
    <path d="M2 0h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9.5l-3.8 2.850A.45.45 0 0 1 5 15.5V13H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Z" />
`);

export const moreIcon = icon(svg`
    <circle cx="8" cy="2.5" r="2" />
    <circle cx="8" cy="8" r="2" />
    <circle cx="8" cy="13.5" r="2" />
`);

export const infoIcon = icon(
    svg`
        <circle cx="3" cy="2.2" r="2.2" />
        <path d="M0 6h4.8v7.5H6V16H0v-2.5h1.2v-5H0Z" />
    `,
    '0 0 6 16',
);

export const warningIcon = icon(svg`
    <path fill-rule="evenodd" d="M6.7 1.5a1.5 1.5 0 0 1 2.6 0l6.5 11.250A1.5 1.5 0 0 1 14.5 15h-13a1.5 1.5 0 0 1-1.3-2.250ZM7 5v5h2V5Zm0 6.5v2h2v-2Z" />
`);
