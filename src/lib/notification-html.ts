import { noChange } from 'lit';
import { directive, Directive, type ChildPart } from 'lit/directive.js';
import { cleanHtml, type CleanHtmlOptions } from './clean-html';

class NotificationHtml extends Directive {
    #shown: string | undefined;

    override render(body: string, options?: CleanHtmlOptions): unknown {
        // The nodes stay while the HTML does, with what the user typed into them
        if (body === this.#shown) {
            return noChange;
        }
        this.#shown = body;
        // In one element, because Lit removes nodes with their own remove(), and a form with a field
        // of that name doesn't have it
        const wrapper = document.createElement('div');
        wrapper.style.display = 'contents';
        wrapper.append(cleanHtml(body, options));
        // A wide table scrolls. One that floats can't be wrapped, or the text wouldn't flow around it
        for (const table of wrapper.querySelectorAll(
            'table:not(table table, [align="left" i], [align="right" i])',
        )) {
            const scroller = document.createElement('div');
            // With room for the outline of a link at the edge
            scroller.style.cssText = 'overflow-x: auto; padding: 4px; margin: -4px';
            table.replaceWith(scroller);
            scroller.append(table);
        }
        return wrapper;
    }

    override update(_part: ChildPart, [body, options]: [string, CleanHtmlOptions?]): unknown {
        return this.render(body, options);
    }
}

/** Shows the body of a notification, which is HTML, cleaned (see clean-html.ts). */
export const notificationHtml = directive(NotificationHtml);
