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
        return wrapper;
    }

    override update(_part: ChildPart, [body, options]: [string, CleanHtmlOptions?]): unknown {
        return this.render(body, options);
    }
}

/** Shows the body of a notification, which is HTML, cleaned (see clean-html.ts). */
export const notificationHtml = directive(NotificationHtml);
