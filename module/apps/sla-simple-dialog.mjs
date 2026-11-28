import {
    bindEnterToConfirm,
    bindEscapeToClose,
    captureReturnFocus,
    focusInitialControl,
    restoreReturnFocus
} from '../helpers/dialog-keyboard.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * Visual "flavor" of a dialog: drives its accent color and header icon via
 * the `flavor-<name>` class and `data-flavor` attribute. See
 * `src/scss/components/_dialog.scss`.
 */
export const DIALOG_FLAVOR_ICONS = {
    action: 'fa-solid fa-crosshairs',
    confirm: 'fa-solid fa-circle-question',
    danger: 'fa-solid fa-triangle-exclamation',
    resource: 'fa-solid fa-star'
};

/** Icon on the primary button, matched to what the action does (not always a dice roll). */
export const DIALOG_ACTION_ICONS = {
    action: 'fa-dice-d20',
    confirm: 'fa-check',
    danger: 'fa-trash',
    resource: 'fa-star'
};

/**
 * Modal with arbitrary HTML body and primary action (Application V2).
 */
export class SlaSimpleContentDialog extends HandlebarsApplicationMixin(ApplicationV2) {
    /** @override */
    static PARTS = {
        body: {
            template: 'systems/sla-industries/templates/dialogs/simple-content-dialog.hbs'
        }
    };

    static async confirmDialog() {
        const form = this.element.querySelector('form');
        const contextRoot = form ?? this.element;
        await this._onConfirm?.(contextRoot);
        this.close();
    }

    static async closeDialog() {
        this.close();
    }

    /** @override */
    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
        super.DEFAULT_OPTIONS,
        {
            tag: 'div',
            classes: ['sla-dialog-window'],
            actions: {
                confirmDialog: SlaSimpleContentDialog.confirmDialog,
                closeDialog: SlaSimpleContentDialog.closeDialog
            }
        },
        { inplace: false }
    );

    /**
     * @param {object} opts
     * @param {string} opts.title
     * @param {string} opts.contentHtml
     * @param {number} [opts.width]
     * @param {string[]} [opts.classes]
     * @param {string} [opts.actionLabel]
     * @param {boolean} [opts.showCancel=true] Show the Cancel button (default). Pass false only for
     *   dialogs that must be dismissed through the window's close control.
     * @param {'action'|'confirm'|'danger'|'resource'} [opts.flavor]
     * @param {(form: HTMLFormElement|null) => void|Promise<void>} opts.onConfirm
     * @param {() => void} [opts.onClose]  Called once when the dialog closes, whether via confirm,
     *   cancel, the window's close control, or Escape.
     */
    constructor(opts) {
        const {
            title,
            contentHtml,
            width = 450,
            classes = [],
            actionLabel = game.i18n.localize('SLA.Dialog.Confirm'),
            showCancel = true,
            flavor = 'action',
            onConfirm,
            onClose
        } = opts;

        super({
            window: { title, icon: DIALOG_FLAVOR_ICONS[flavor] ?? DIALOG_FLAVOR_ICONS.action },
            position: { width },
            classes: ['sla-dialog-window', 'dialog', `flavor-${flavor}`, ...classes]
        });

        /** @type {HTMLElement|null} Where focus returns when the dialog closes. */
        this._returnFocus = captureReturnFocus();
        this._title = title;
        this._contentHtml = contentHtml;
        this._actionLabel = actionLabel;
        this._flavor = flavor;
        this._showCancel = showCancel;
        /** @type {(form: HTMLFormElement|null) => void|Promise<void>|undefined} */
        this._onConfirm = onConfirm;
        /** @type {(() => void)|undefined} */
        this._onCloseCallback = onClose;
    }

    /** @override */
    async _prepareContext() {
        const context = await super._prepareContext();
        context.title = this._title;
        context.html = this._contentHtml;
        context.actionLabel = this._actionLabel;
        context.actionIcon = DIALOG_ACTION_ICONS[this._flavor] ?? DIALOG_ACTION_ICONS.action;
        context.showCancel = this._showCancel;
        return context;
    }

    /** @type {AbortController | null} */
    #uiAbort = null;

    /** @override */
    async _onClose(options) {
        this.#uiAbort?.abort();
        this.#uiAbort = null;
        const result = await super._onClose(options);
        restoreReturnFocus(this._returnFocus);
        this._onCloseCallback?.();
        return result;
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        this.#uiAbort?.abort();
        this.#uiAbort = new AbortController();
        bindEscapeToClose(this.element, this.#uiAbort.signal, () => this.close());
        bindEnterToConfirm(this.element, this.#uiAbort.signal, () => SlaSimpleContentDialog.confirmDialog.call(this));
        if (options?.isFirstRender) focusInitialControl(this.element);
    }
}
