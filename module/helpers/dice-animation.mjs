/**
 * Dice So Nice helpers. Kept free of Foundry globals so the visibility rules are unit-testable.
 */

/**
 * Dice So Nice visibility arguments for animating a roll that belongs to a chat message.
 * `whisper` is the list of user ids allowed to see it (null = everyone); `blind` hides the dice
 * from the current user, which only applies to a non-GM on a blind message.
 *
 * @param {{ whisper?: string[], blind?: boolean } | null | undefined} message
 * @param {{ isGM?: boolean }} user The user whose client is running the animation.
 * @returns {{ whisper: string[] | null, blind: boolean }}
 */
export function getDiceAnimationArgs(message, user) {
    const whisper = message?.whisper?.length ? Array.from(message.whisper) : null;
    return { whisper, blind: Boolean(message?.blind) && !user?.isGM };
}

/**
 * Animate a roll with Dice So Nice (when installed), honouring the visibility of its message.
 *
 * @param {object} roll
 * @param {{ whisper?: string[], blind?: boolean, id?: string } | null | undefined} message
 * @param {object} user
 * @param {{ showForRoll: Function } | undefined} dice3d `game.dice3d`
 * @returns {Promise<boolean>} true when an animation was requested
 */
export async function showRollAnimation(roll, message, user, dice3d) {
    if (!dice3d) return false;
    const { whisper, blind } = getDiceAnimationArgs(message, user);
    await dice3d.showForRoll(roll, user, true, whisper, blind, message?.id);
    return true;
}

/**
 * Whether a user may NOT see the dice of a message's roll. Mirrors core's `ChatMessage#isContentVisible`:
 * the author sees their own roll unless it is blind (GMs always do); everyone else must be a whisper
 * recipient when the message is whispered.
 *
 * @param {{ blind?: boolean, whisper?: string[], author?: { id?: string } } | null | undefined} message
 * @param {{ id?: string, isGM?: boolean }} user
 * @returns {boolean}
 */
export function isRollHiddenFromUser(message, user) {
    if (!message) return false;
    const whisper = message.whisper ?? [];
    if (message.author?.id && message.author.id === user?.id) {
        return Boolean(message.blind) && !user?.isGM;
    }
    return whisper.length > 0 && !whisper.includes(user?.id);
}

/**
 * Body of the `diceSoNiceRollStart(messageId, context)` hook: set `context.blind` for a user who may
 * not see the roll, so Dice So Nice does not animate its dice on their screen. It only ever turns
 * `blind` on; a roll Dice So Nice already blinded stays blinded. Rolls with no message (API calls,
 * `messageId` null) and unknown messages are left alone.
 *
 * @param {string | null | undefined} messageId
 * @param {{ blind?: boolean }} context Dice So Nice's mutable roll context
 * @param {{ getMessage: (id: string) => object | undefined, user: object, enabled: boolean }} deps
 * @returns {boolean} true when this call blinded the animation
 */
export function applyDiceSoNiceVisibility(messageId, context, { getMessage, user, enabled }) {
    if (!enabled || !messageId || !context) return false;
    if (!isRollHiddenFromUser(getMessage(messageId), user)) return false;
    if (context.blind) return false;
    context.blind = true;
    return true;
}
