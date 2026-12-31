import { format } from 'date-fns/format';
import { formatDistanceToNow } from 'date-fns/formatDistanceToNow';
import { isPast } from 'date-fns/isPast';

export interface DueDate {
    readonly text: string;
    readonly past: boolean;
}

/** "Due on 02/03/2099", or "Due over 15 years ago on 08/09/2011" for a date in the past. */
export function dueDate(date: { readonly time: number } | null | undefined): DueDate | undefined {
    const time = new Date(date?.time ?? Number.NaN);
    if (Number.isNaN(time.getTime())) {
        return undefined;
    }
    const past = isPast(time);
    const ago = past ? ` ${formatDistanceToNow(time, { addSuffix: true })}` : '';
    return { text: `Due${ago} on ${format(time, 'MM/dd/yyyy')}`, past };
}
