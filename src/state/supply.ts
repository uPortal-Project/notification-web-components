import type { AnyStateMachine } from 'xstate';
import { runSafely } from './log-error';

type Supplied<TMachine extends AnyStateMachine> = NonNullable<
    NonNullable<Parameters<TMachine['provide']>[0]>['actions']
>;

/**
 * The machine with what it does in the page: functions for actions that do nothing in the machine
 * itself. They run at once, before the next render and before the machine has its new state.
 *
 * An error in an action would stop the actor for good. So an error in one of these functions is
 * logged, and the machine goes on. A machine that has to know whether something failed needs an
 * actor with `onError` instead.
 */
export function supply<TMachine extends AnyStateMachine>(
    machine: TMachine,
    actions: Supplied<TMachine>,
): TMachine {
    const safe = Object.fromEntries(
        Object.entries(actions).map(([name, action]) => {
            if (typeof action !== 'function' || 'resolve' in action) {
                // XState would resolve assign() or emit() itself, and can't inside this function
                throw new TypeError(`The action ${name} is not a plain function`);
            }
            // The types of provide() have checked the function against the machine
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion
            const run = action as (...given: unknown[]) => unknown;
            return [
                name,
                (...given: unknown[]): void => {
                    runSafely(`The action ${name} failed.`, () => run(...given));
                },
            ];
        }),
    );
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same machine
    return machine.provide({ actions: safe }) as TMachine;
}
