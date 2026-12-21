/**
 * Static (dice-free) damage formula resolution. The single place that turns a damage formula such as
 * "@str + 2" into a number.
 *
 * Formula text is item data that a player can edit, and it is re-rendered on other users' clients
 * (for example a GM's difficulty change). It must never reach `eval` or the `Function` constructor.
 * Variables are substituted with Foundry's own `Roll.replaceFormulaData`, then the result is read by
 * a small arithmetic parser that accepts only numbers, `+ - * /`, unary signs and parentheses.
 * Anything else resolves to `null`, and callers keep the formula as written.
 *
 * Pure apart from the global `Roll.replaceFormulaData`, so it is unit-testable without Foundry.
 */

/** Dice notation such as `1d6`, `2d4+1` or `d6`. A letter `d` inside a variable (`@dmgMod`) is not dice. */
const DICE_PATTERN = /(?:^|[^@\w.])\d*d\d+/i;

/**
 * @param {string|number} formula
 * @returns {boolean}
 */
export function isDiceFormula(formula) {
    return DICE_PATTERN.test(String(formula ?? ''));
}

/**
 * Split arithmetic text into number and operator tokens. Returns null on any other character.
 *
 * @param {string} text
 * @returns {string[]|null}
 */
function tokenize(text) {
    const tokens = [];
    let rest = text;
    for (;;) {
        rest = rest.trimStart();
        if (!rest) return tokens;
        const match = /^(\d+(?:\.\d+)?|[+\-*/()])/.exec(rest);
        if (!match) return null;
        tokens.push(match[1]);
        rest = rest.slice(match[1].length);
    }
}

/**
 * Evaluate tokens with standard precedence. Throws on malformed input; the caller turns that into null.
 *
 * @param {string[]} tokens
 * @returns {number}
 */
function evaluateTokens(tokens) {
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    function expression() {
        let value = term();
        while (peek() === '+' || peek() === '-') {
            const op = next();
            const rhs = term();
            value = op === '+' ? value + rhs : value - rhs;
        }
        return value;
    }

    function term() {
        let value = unary();
        while (peek() === '*' || peek() === '/') {
            const op = next();
            const rhs = unary();
            value = op === '*' ? value * rhs : value / rhs;
        }
        return value;
    }

    function unary() {
        if (peek() === '-') {
            next();
            return -unary();
        }
        if (peek() === '+') {
            next();
            return unary();
        }
        return primary();
    }

    function primary() {
        const token = next();
        if (token === '(') {
            const value = expression();
            if (next() !== ')') throw new SyntaxError('unclosed parenthesis');
            return value;
        }
        if (token !== undefined && /^\d/.test(token)) return Number(token);
        throw new SyntaxError('unexpected token');
    }

    const value = expression();
    if (pos !== tokens.length) throw new SyntaxError('trailing tokens');
    return value;
}

/**
 * Resolve a static formula to a whole number.
 *
 * @param {string|number} formula
 * @param {object} [rollData] actor roll data for `@` substitution
 * @returns {number|null} the rounded value, or null when the text is not plain arithmetic
 */
export function resolveStaticFormula(formula, rollData = {}) {
    try {
        const replaced = Roll.replaceFormulaData(String(formula ?? ''), rollData ?? {});
        const tokens = tokenize(replaced);
        if (!tokens || tokens.length === 0) return null;
        const rounded = Math.round(evaluateTokens(tokens));
        return Number.isFinite(rounded) ? rounded : null;
    } catch (_err) {
        return null;
    }
}

/**
 * Label for a damage button: a static formula resolved and raised to the weapon minimum, matching the
 * damage roll. Dice formulas and unresolvable text are shown as written.
 *
 * @param {string|number} formula
 * @param {object|null} [actor]
 * @param {number} [minDamage=0]
 * @returns {string}
 */
export function resolveDamageDisplay(formula, actor = null, minDamage = 0) {
    const formulaStr = String(formula ?? '0').trim();
    if (!formulaStr || formulaStr === '0') return '0';
    if (isDiceFormula(formulaStr)) return formulaStr;

    const resolved = resolveStaticFormula(formulaStr, actor?.getRollData?.() ?? {});
    if (resolved === null) return formulaStr;
    const min = Math.max(0, Number(minDamage) || 0);
    return String(Math.max(min, Math.max(0, resolved)));
}
