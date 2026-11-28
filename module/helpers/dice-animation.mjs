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
