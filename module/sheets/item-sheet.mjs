/**
 * SLA item sheet (Application V2).
 * @extends {HandlebarsApplicationMixin(ItemSheetV2)}
 */
import { describeDrugDuration } from '../documents/derived/effect-duration.mjs';
import { enrichItemDescription } from '../helpers/item-sheet.mjs';
import { bindSheetActionKeyboard, makeSheetActionsKeyboardOperable } from '../helpers/action-keyboard.mjs';
import { notify } from '../helpers/notify.mjs';
import { effectiveReward, payoutCandidates } from '../helpers/money-ledger-pure.mjs';
import { bindTabKeyboardNav } from '../helpers/tab-keyboard-nav.mjs';
import { effectChangeRows, summarizeActiveEffectChange } from '../documents/derived/active-effects.mjs';
import {
    APPLY_ON_FLAG_KEY,
    APPLY_ON_FLAG_SCOPE,
    APPLY_ON_VALUES,
    buildApplyOnSelect
} from '../documents/derived/effect-triggers.mjs';
import {
    handleWeaponDrop,
    handleWeaponSkillDrop,
    handleDisciplineDrop,
    handleSkillDrop,
    handleSkillDelete
} from '../helpers/drop-handlers.mjs';
import { applyItemTheme } from '../helpers/item-theme.mjs';

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/** Visual drag feedback — every item-sheet drop target carries `.sla-drop`. */
const DROP_ZONE_SELECTOR = '.sla-drop';

export class SlaItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
    /**
     * Tab contract (#243 Phase 1; effects-tab scope revised for #363):
     * - `useTwoTabs: true` types render a Details + Description sheet only — no Effects tab. This
     *   is every type nothing ever transfers an embedded Active Effect from: Skill, Discipline,
     *   Explosive, Magazine, Species, Package and Blueprint News (an Effects tab once existed on
     *   several of these, but no code path ever applied what a GM put there to the actor, so it
     *   did nothing — #363).
     * - All other types render the full Details + Description + Effects layout, and each one has a
     *   real mechanism that applies its embedded effects to the actor: Drug (toggle active), Toxicant
     *   (failed infection test), Ebb Formula (post-roll chat button), Trait (grant/revoke — see
     *   `SlaActor._onCreateDescendantDocuments`/`_onDeleteDescendantDocuments`), and Item/Gear,
     *   Weapon and Armor (equip toggle — see `SlaItem#setEquipped`).
     * - `useCataloguePart: true` types have a Details tab that uses the catalogue partial
     *   (physical inventory items).
     * No inherited default here on purpose — every concrete subclass must set both explicitly.
     * `tests/unit/item-sheet-registration.test.mjs` asserts every registered type has both set,
     * so a subclass that forgets either is caught there rather than by a silently wrong tab count.
     * @type {boolean}
     */
    static useTwoTabs;

    /** @type {boolean} */
    static useCataloguePart;

    /**
     * Per-type context hook. Default no-op; subclasses override to add fields their partial needs.
     * @param {object} context
     * @returns {Promise<object>|object}
     */
    async _prepareTypeContext(context) {
        return context;
    }

    /** @override */
    static PARTS = {
        body: {
            template: 'systems/sla-industries/templates/item/item-sheet-v2.hbs',
            // Mount inside the application root <form> (tag: "form"); otherwise fields can render outside it and <prose-mirror> will not persist.
            root: true,
            scrollable: ['']
        }
    };

    /** @override */
    static TABS = {
        primary: {
            tabs: [
                { id: 'attributes', label: 'SLA.ItemSheet.Tab.Details' },
                { id: 'description', label: 'SLA.ItemSheet.Tab.Description' },
                { id: 'effects', label: 'SLA.ItemSheet.Tab.Effects' }
            ],
            initial: 'attributes'
        }
    };

    /**
     * @param {PointerEvent} event
     * @param {HTMLElement} target
     */
    static async removeWeaponLink(event, target) {
        event.preventDefault();
        await this.item.update({ 'system.linkedWeapon': '' });
    }

    /**
     * @param {PointerEvent} event
     * @param {HTMLElement} target
     */
    static async removeSkillLink(event, target) {
        event.preventDefault();
        await this.item.update({ 'system.skill': '' });
    }

    /**
     * @param {PointerEvent} event
     * @param {HTMLElement} target
     */
    static async removeDisciplineLink(event, target) {
        event.preventDefault();
        await this.item.update({ 'system.discipline': '' });
    }

    /**
     * @param {PointerEvent} event
     * @param {HTMLElement} target
     */
    static async deleteSkillGrant(event, target) {
        event.preventDefault();
        const el = target.closest('[data-index]');
        const index = Number(el?.dataset.index);
        if (Number.isNaN(index)) return;
        await handleSkillDelete(index, this.item);
    }

    /**
     * Header control: open item image in ImagePopout (includes Show Players via core share).
     * @param {PointerEvent} event
     * @param {HTMLElement} target
     */
    static showItemArtwork(event, target) {
        event.preventDefault();
        const item = this.item;
        if (!item) return;
        const src = item.img;
        if (!src) {
            notify.warn('SLA.ItemSheet.NoImage');
            return;
        }
        const ImagePopout = foundry.applications.apps?.ImagePopout ?? globalThis.ImagePopout;
        if (!ImagePopout) {
            notify.error('SLA.Notify.Common.ImageViewerUnavailable');
            return;
        }
        const popout = new ImagePopout({
            src,
            uuid: item.uuid,
            window: { title: item.name }
        });
        popout.render(true);
    }

    /** @override */
    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
        super.DEFAULT_OPTIONS,
        {
            tag: 'form',
            form: {
                ...(super.DEFAULT_OPTIONS.form ?? {}),
                submitOnChange: true,
                closeOnSubmit: false
            },
            classes: ['sla-industries', 'sheet', 'item'],
            position: {
                width: 550,
                height: 600
            },
            window: {
                frame: true,
                resizable: true,
                minimizable: true
            },
            actions: {
                removeWeaponLink: SlaItemSheet.removeWeaponLink,
                removeSkillLink: SlaItemSheet.removeSkillLink,
                removeDisciplineLink: SlaItemSheet.removeDisciplineLink,
                deleteSkillGrant: SlaItemSheet.deleteSkillGrant,
                showItemArtwork: SlaItemSheet.showItemArtwork,
                buyItem: SlaItemSheet.buyItem,
                completeBpn: SlaItemSheet.completeBpn
            }
        },
        { inplace: false }
    );

    /** Buy this owned item: logs a purchase for its price in the item's currency. */
    static async buyItem() {
        const item = this.item;
        const actor = item.parent;
        if (actor?.type !== 'character') return;
        await game.sla.ledger.logPurchase(actor, {
            amount: item.system.price,
            currency: item.system.priceCurrency,
            category: 'gear',
            description: item.name
        });
    }

    /** GM: pick which player characters are paid this BPN's reward, then complete it. */
    static async completeBpn() {
        const bpn = this.item;
        if (!game.user.isGM) return;
        const assigned = new Set(game.users.filter((u) => !u.isGM && u.character).map((u) => u.character.id));
        const chars = game.actors.filter((a) => a.type === 'character');
        if (!chars.length) {
            notify.warn('SLA.Ledger.Bpn.NoCharacters');
            return;
        }
        // A BPN that was already paid out asks before paying again.
        if (bpn.system.completed) {
            const again = await foundry.applications.api.DialogV2.confirm({
                window: { title: game.i18n.localize('SLA.Ledger.Bpn.AlreadyPaidTitle'), icon: 'fa-solid fa-coins' },
                content: `<p>${game.i18n.localize('SLA.Ledger.Bpn.AlreadyPaid')}</p>`,
                rejectClose: false
            });
            if (!again) return;
        }
        const candidates = payoutCandidates(
            chars.map((a) => ({
                id: a.id,
                name: a.name,
                hasPlayerOwner: a.hasPlayerOwner,
                isAssigned: assigned.has(a.id)
            }))
        );
        const rows = candidates
            .map(
                (c) =>
                    `<div class="form-group"><label><input type="checkbox" name="pay-${c.id}" ${c.selected ? 'checked' : ''} /> ${foundry.utils.escapeHTML(c.name)}</label></div>`
            )
            .join('');
        const reward = `${effectiveReward(bpn.system)} ${game.i18n.localize(`SLA.Ledger.Currency.${bpn.system.payoutCurrency === 'unis' ? 'unis' : 'credits'}`)}`;
        const result = await foundry.applications.api.DialogV2.prompt({
            window: { title: game.i18n.localize('SLA.Ledger.Bpn.SelectPayees') },
            content: `<p>${reward}</p><form>${rows}</form>`,
            ok: {
                label: game.i18n.localize('SLA.Ledger.Bpn.CompleteAndPay'),
                callback: (event, button) => {
                    const fd = new foundry.applications.ux.FormDataExtended(button.form).object;
                    return chars.filter((a) => fd[`pay-${a.id}`]).map((a) => ({ actor: a }));
                }
            },
            rejectClose: false
        });
        if (!result?.length) {
            if (result) notify.warn('SLA.Ledger.Bpn.NoneSelected');
            return;
        }
        await game.sla.ledger.completeBpn(bpn, result);
    }

    /** @override */
    _getHeaderControls() {
        const controls = super._getHeaderControls();
        const artworkActions = new Set(['showArtwork', 'showPortrait', 'showItemArtwork']);
        if (controls.some((c) => artworkActions.has(String(c?.action ?? '')))) {
            return controls;
        }
        return [
            ...controls,
            {
                icon: 'fa-solid fa-image',
                label: game.i18n.localize('SLA.ItemSheet.ViewArtwork'),
                action: 'showItemArtwork',
                ownership: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER
            }
        ];
    }

    /** @override */
    changeTab(tab, group, options) {
        const result = super.changeTab(tab, group, options);
        if (this.element instanceof HTMLElement) this.#syncTabAccessibility(this.element);
        return result;
    }

    /** @param {HTMLElement} root */
    #syncTabAccessibility(root) {
        const tabs = root.querySelectorAll('nav.sheet-tabs [role="tab"]');
        for (const tab of tabs) {
            if (!(tab instanceof HTMLElement)) continue;
            const selected = tab.classList.contains('active');
            tab.setAttribute('aria-selected', selected ? 'true' : 'false');
            tab.setAttribute('tabindex', selected ? '0' : '-1');
            const panelId = tab.getAttribute('aria-controls');
            const panel = panelId ? root.querySelector(`#${panelId}`) : null;
            if (panel instanceof HTMLElement) {
                panel.hidden = !selected;
            }
        }
    }

    /** @type {AbortController | null} */
    #dropListenersAbort = null;

    /** @type {ResizeObserver | null} */
    #itemSheetScrollObserver = null;

    /** @type {AbortController | null} */
    #scrollLayoutAbort = null;

    // --------------------------------------------
    //  DATA PREPARATION
    // --------------------------------------------

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const item = this.item;

        context.item = item;
        context.system = item.system;
        context.flags = item.flags;
        context.config = CONFIG.SLA;
        context.owner = item.isOwner;
        context.isGM = game.user.isGM;
        // A BPN with no numeric reward yet pays the number printed in its reward text.
        const printedReward = effectiveReward({ creditsReward: item.system.creditsReward });
        context.rewardFallback = item.type === 'blueprintNews' && !(item.system.reward > 0) ? printedReward : 0;
        context.canBuy = item.parent?.type === 'character' && item.parent.isOwner;
        context.editable = this.isEditable;

        context.useTwoTabs = this.constructor.useTwoTabs;
        context.useCataloguePart = this.constructor.useCataloguePart;
        context.tabs = this._prepareTabs('primary');
        if (!context.useTwoTabs) {
            context.itemEffects = Array.from(item.effects).map((e) => ({
                id: e.id,
                name: e.name,
                img: e.img,
                disabled: e.disabled,
                changes: effectChangeRows(e).map(summarizeActiveEffectChange),
                applyOn: this.#prepareApplyOnSelect(e)
            }));
        }

        // A drug with no duration text still has one if an effect carries it; show that in the field.
        const effectDuration = describeDrugDuration('', item.effects);
        context.durationPlaceholder =
            effectDuration === 'Unknown'
                ? game.i18n.localize('SLA.ItemSheet.Drug.DurationPlaceholder')
                : effectDuration;

        context.enrichedDescription = await enrichItemDescription(item);

        return this._prepareTypeContext(context);
    }

    /**
     * Options for an effect row's "applies" selector, or `null` when this item type has a single
     * trigger and so nothing to choose.
     * @param {ActiveEffect} effect
     * @returns {{ options: Array<{ value: string, label: string, selected: boolean }> } | null}
     */
    #prepareApplyOnSelect(effect) {
        const select = buildApplyOnSelect(effect, this.item.type);
        if (!select) return null;
        const kindLabel = (kind) => game.i18n.localize(`SLA.ItemSheet.Effects.ApplyOn.Kind.${kind}`);
        return {
            options: [
                {
                    value: '',
                    label: game.i18n.format('SLA.ItemSheet.Effects.ApplyOn.Default', {
                        kind: kindLabel(select.defaultValue)
                    }),
                    selected: select.current === ''
                },
                ...select.values.map((value) => ({
                    value,
                    label: kindLabel(value),
                    selected: select.current === value
                }))
            ]
        };
    }

    /**
     * Magazine template exposes an empty <option value=""> for ammo type; invalid StringField values can reject the whole update (including description).
     * @param {object} data
     */
    #coerceMagazineAmmoTypeOnSubmit(data) {
        if (this.item?.type !== 'magazine' || !data || typeof data !== 'object') return;
        const raw = foundry.utils.getProperty(data, 'system.ammoType');
        if (raw === '' || raw === null || raw === undefined) {
            foundry.utils.setProperty(data, 'system.ammoType', 'standard');
        }
    }

    /**
     * Core form pipeline omits <prose-mirror> from FormData; merge live description before the Item update runs.
     * @override
     */
    _prepareSubmitData(event, form, formData, updateData) {
        const data = super._prepareSubmitData(event, form, formData, updateData);
        if (!this.isEditable || !(form instanceof HTMLFormElement)) return data;
        const el = form.querySelector('prose-mirror[name="system.description"]');
        if (!el) return data;
        try {
            if (typeof el.isDirty === 'function' && el.isDirty() && typeof el.save === 'function') el.save();
        } catch {
            /* ignore */
        }
        const html = typeof el.value === 'string' ? el.value : '';
        foundry.utils.setProperty(data, 'system.description', html);
        this.#coerceMagazineAmmoTypeOnSubmit(data);
        return data;
    }

    /** @override */
    async _onClose(options) {
        this.#scrollLayoutAbort?.abort();
        this.#scrollLayoutAbort = null;
        this.#itemSheetScrollObserver?.disconnect();
        this.#itemSheetScrollObserver = null;
        this.#dropListenersAbort?.abort();
        this.#dropListenersAbort = null;
        return super._onClose(options);
    }

    /** @override */
    async _preClose(options) {
        await this.#flushDescriptionProseMirrorIfNeeded();
        return super._preClose(options);
    }

    /** @returns {HTMLFormElement|HTMLElement} Scope that contains sheet fields (form root vs wrapper). */
    #formFieldRoot() {
        const f = this.form;
        if (f instanceof HTMLFormElement) return f;
        const el = this.element;
        if (el instanceof HTMLFormElement) return el;
        return el;
    }

    /**
     * With `PARTS.body.root: true`, Foundry does not wrap the template in its scrollable part host; flex alone often
     * never yields a bounded height. Pin .sheet-body max-height to the visible window-content (viewport) box.
     */
    #bindItemSheetScrollLayout() {
        this.#scrollLayoutAbort?.abort();
        this.#itemSheetScrollObserver?.disconnect();
        this.#scrollLayoutAbort = new AbortController();
        const { signal } = this.#scrollLayoutAbort;

        const root = this.#formFieldRoot();
        const sheetBody = root?.querySelector?.('.sheet-body');
        if (!(sheetBody instanceof HTMLElement)) return;

        const resolveHost = () => {
            let el = this.element?.closest?.('.window-content');
            if (el instanceof HTMLElement) return el;
            el = this.element?.closest?.('.application__body');
            if (el instanceof HTMLElement) return el;
            let walk = this.element instanceof HTMLElement ? this.element : null;
            for (let i = 0; i < 15 && walk instanceof HTMLElement; i++, walk = walk.parentElement) {
                const cls = typeof walk.className === 'string' ? walk.className : '';
                if (/\bwindow-content\b/.test(cls)) return walk;
            }
            return this.element instanceof HTMLElement ? this.element.parentElement : null;
        };

        const apply = () => {
            const host = resolveHost();
            const bodyBr = sheetBody.getBoundingClientRect();
            const slack = 12;
            let maxH;

            if (host instanceof HTMLElement) {
                const hostBr = host.getBoundingClientRect();
                maxH = Math.floor(hostBr.bottom - bodyBr.top - slack);
            }

            const ph = Number(this.position?.height);
            if (!Number.isFinite(maxH) || maxH > 2400 || maxH < 40) {
                if (Number.isFinite(ph) && ph > 100) {
                    let chrome = 48;
                    for (const sel of ['.sheet-header', '.sheet-tabs', '.sla-item-tab-nav']) {
                        const e = root.querySelector(sel);
                        if (e instanceof HTMLElement) chrome += e.getBoundingClientRect().height;
                    }
                    maxH = Math.floor(ph - chrome);
                }
            }

            maxH = Math.max(100, maxH ?? 200);
            const viewportCap = Math.floor((globalThis.innerHeight ?? 800) - bodyBr.top - 24);
            if (Number.isFinite(viewportCap) && viewportCap > 100) maxH = Math.min(maxH, viewportCap);

            sheetBody.style.maxHeight = `${maxH}px`;
            sheetBody.style.overflowY = 'auto';
            sheetBody.style.minHeight = '0';
        };

        queueMicrotask(() => {
            apply();
            requestAnimationFrame(() => {
                apply();
                requestAnimationFrame(apply);
            });
        });

        const host = resolveHost();
        if (host instanceof HTMLElement) {
            this.#itemSheetScrollObserver = new ResizeObserver(() => apply());
            this.#itemSheetScrollObserver.observe(host);
        }
        globalThis.addEventListener?.('resize', apply, { signal });
    }

    /** Read HTML from a prose-mirror; optional CustomEvent may carry detail. */
    #readProseMirrorDescriptionValue(el, event) {
        if (typeof el.value === 'string') return el.value;
        if (event instanceof CustomEvent && event.detail != null) {
            const d = event.detail;
            if (typeof d === 'string') return d;
            if (typeof d?.html === 'string') return d.html;
            if (typeof d?.value === 'string') return d.value;
        }
        return '';
    }

    /** App V2: no default `[data-edit]` wiring for item art. */
    async #openItemImagePicker() {
        const Picker = foundry.applications.apps?.FilePicker ?? globalThis.FilePicker;
        if (!Picker) {
            notify.error('SLA.Notify.Common.FilePickerUnavailable');
            return;
        }
        const fp = new Picker({
            type: 'image',
            current: this.item.img,
            callback: (path) => {
                if (path) void this.item.update({ img: path });
            }
        });
        await fp.render(true);
    }

    async #flushDescriptionProseMirrorIfNeeded() {
        if (!this.isEditable) return;
        const el = this.#formFieldRoot().querySelector?.('prose-mirror[name="system.description"]');
        if (!el) return;
        try {
            if (typeof el.isDirty === 'function' && el.isDirty() && typeof el.save === 'function') el.save();
        } catch {
            /* ignore */
        }
        await this.#persistItemDescriptionFromElement(el, null);
    }

    /** @param {HTMLElement} el @param {Event | null} event */
    async #persistItemDescriptionFromElement(el, event) {
        if (!el || el.getAttribute('name') !== 'system.description') return;
        let next = this.#readProseMirrorDescriptionValue(el, event);
        if (event?.type === 'close' && next === (this.item.system.description ?? '')) {
            await Promise.resolve();
            next = this.#readProseMirrorDescriptionValue(el, null);
        }
        const cur = this.item.system.description ?? '';
        if (next === cur) return;
        await this.item.update({ 'system.description': next });
    }

    /** ProseMirror is not a native form control; submitOnChange often never runs for description-only edits. */
    #persistItemDescriptionHtml = async (event) => {
        await this.#persistItemDescriptionFromElement(event.currentTarget, event);
    };

    /**
     * App V2 tab binding targets `.content`; this sheet uses `.sheet-body` (same as actor sheet).
     * @param {PointerEvent} event
     */
    #onItemTabNavClick = (event) => {
        const raw = event.target;
        const el = raw instanceof Element ? raw : raw?.parentElement;
        const tabNavLink = el?.closest?.('nav.sheet-tabs.tabs [data-tab]');
        if (!tabNavLink?.dataset?.tab || !tabNavLink.dataset?.group) return;
        event.preventDefault();
        event.stopPropagation();
        this.changeTab(tabNavLink.dataset.tab, tabNavLink.dataset.group, { event, navElement: tabNavLink });
    };

    /** @param {PointerEvent} event */
    #onItemEffectUiClick = async (event) => {
        const t = event.target;
        if (!(t instanceof Element)) return;
        if (t.closest('.sla-item-effect-create')) {
            event.preventDefault();
            if (!this.isEditable) return;
            await this.item.createEmbeddedDocuments('ActiveEffect', [
                {
                    name: game.i18n.localize('DOCUMENT.ActiveEffect'),
                    img: this.item.img || 'icons/svg/aura.svg',
                    disabled: false,
                    transfer: true
                }
            ]);
            this.render(false);
            return;
        }
        const editBtn = t.closest('.sla-item-effect-edit');
        if (editBtn) {
            event.preventDefault();
            const id = editBtn.dataset.effectId;
            const effect = id ? this.item.effects.get(id) : null;
            effect?.sheet?.render(true);
            return;
        }
        const delBtn = t.closest('.sla-item-effect-delete');
        if (delBtn) {
            event.preventDefault();
            if (!this.isEditable) return;
            const id = delBtn.dataset.effectId;
            const effect = id ? this.item.effects.get(id) : null;
            if (effect) await effect.delete();
            this.render(false);
        }
    };

    /** @param {Event} event */
    #onItemEffectApplyOnChange = async (event) => {
        const el = event.target;
        if (!(el instanceof HTMLSelectElement) || !el.classList.contains('sla-item-effect-apply-on')) return;
        if (!this.isEditable) return;
        const effect = el.dataset.effectId ? this.item.effects.get(el.dataset.effectId) : null;
        if (!effect) return;
        // '' is the "Default" option: drop the flag so the effect follows its item type again.
        if (!el.value) await effect.unsetFlag(APPLY_ON_FLAG_SCOPE, APPLY_ON_FLAG_KEY);
        else if (APPLY_ON_VALUES.includes(el.value))
            await effect.setFlag(APPLY_ON_FLAG_SCOPE, APPLY_ON_FLAG_KEY, el.value);
        this.render(false);
    };

    /** @param {Event} event */
    #onItemEffectSearchInput = (event) => {
        const el = event.currentTarget;
        if (!(el instanceof HTMLInputElement)) return;
        const root = this.#formFieldRoot();
        const q = el.value.toLowerCase().trim();
        let visible = 0;
        const rows = root.querySelectorAll('.sla-item-effect-row');
        for (const row of rows) {
            if (!(row instanceof HTMLElement)) continue;
            const n = (row.dataset.effectName || '').toLowerCase();
            const hide = Boolean(q) && !n.includes(q);
            row.classList.toggle('sla-effect-filtered', hide);
            if (!hide) visible++;
        }
        // A search that hides every row says so, instead of leaving an empty list
        const none = root.querySelector('.sla-effect-no-results');
        if (none instanceof HTMLElement) none.hidden = !(q && rows.length && visible === 0);
    };

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        applyItemTheme(this.element?.querySelector?.('.window-content'), this.item?.type);
        this.#bindItemSheetScrollLayout();
        this.#dropListenersAbort?.abort();

        this.#dropListenersAbort = new AbortController();
        const { signal } = this.#dropListenersAbort;
        const root = this.#formFieldRoot();

        if (root.querySelector?.('nav.sheet-tabs.tabs[data-group="primary"]')) {
            root.addEventListener('click', this.#onItemTabNavClick, { signal, capture: true });
            bindTabKeyboardNav(root, signal);
        }

        root.addEventListener('click', this.#onItemEffectUiClick, { signal });
        root.addEventListener('change', this.#onItemEffectApplyOnChange, { signal });
        this.#syncTabAccessibility(root);

        const itemFxSearch = root.querySelector('.sla-item-effect-search');
        if (itemFxSearch instanceof HTMLInputElement) {
            itemFxSearch.addEventListener('input', this.#onItemEffectSearchInput, { signal });
        }

        if (!this.isEditable) return;

        const portrait = root.querySelector('.profile-img[data-edit="img"]');
        if (portrait instanceof HTMLElement) {
            portrait.addEventListener(
                'click',
                (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void this.#openItemImagePicker();
                },
                { signal }
            );
        }
        // The portrait is an <img data-edit>, which is neither focusable nor keyboard-activatable by default.
        makeSheetActionsKeyboardOperable(root);
        bindSheetActionKeyboard(root, signal);

        this.#bindDropZoneHandlers(root, signal);
        this.#bindDropZoneDragFeedback(root, signal);

        const bindProseMirror = () => {
            for (const el of root.querySelectorAll('prose-mirror[name="system.description"]')) {
                el.addEventListener('save', this.#persistItemDescriptionHtml, { signal });
                el.addEventListener('close', this.#persistItemDescriptionHtml, { signal });
                el.addEventListener('change', this.#persistItemDescriptionHtml, { signal });
            }
        };
        queueMicrotask(bindProseMirror);
    }

    /**
     * @param {HTMLElement} root
     * @param {AbortSignal} signal
     */
    #bindDropZoneHandlers(root, signal) {
        for (const weaponLink of root.querySelectorAll('.weapon-link')) {
            weaponLink.addEventListener('drop', this.#onDropWeapon, { signal });
            weaponLink.addEventListener('dragover', SlaItemSheet.#onDragOver, { signal });
        }

        for (const skillLinkBox of root.querySelectorAll('.skill-link-box')) {
            skillLinkBox.addEventListener('dragover', SlaItemSheet.#onDragOver, { signal });
            skillLinkBox.addEventListener('drop', this.#onDropWeaponSkill, { signal });
        }

        for (const disciplineZone of root.querySelectorAll('.discipline-drop-zone')) {
            disciplineZone.addEventListener('drop', this.#onDropDiscipline, { signal });
            disciplineZone.addEventListener('dragover', SlaItemSheet.#onDisciplineDragOver, { signal });
        }

        for (const skillGrant of root.querySelectorAll('.skill-grant-area')) {
            skillGrant.addEventListener('dragover', SlaItemSheet.#onDragOver, { signal });
            skillGrant.addEventListener('drop', this.#onDropSkill, { signal });
        }
    }

    /**
     * Toggle `.is-drag-over` on all item-sheet drop targets during drag (#243 phase 7).
     * @param {HTMLElement} root
     * @param {AbortSignal} signal
     */
    #bindDropZoneDragFeedback(root, signal) {
        const zones = [...root.querySelectorAll(DROP_ZONE_SELECTOR)].filter((zone) => zone instanceof HTMLElement);
        if (!zones.length) return;

        for (const zone of zones) {
            zone.addEventListener(
                'dragenter',
                (event) => {
                    event.preventDefault();
                    zone.classList.add('is-drag-over');
                },
                { signal }
            );

            zone.addEventListener(
                'dragleave',
                (event) => {
                    const related = event.relatedTarget;
                    if (related instanceof Node && zone.contains(related)) return;
                    zone.classList.remove('is-drag-over');
                },
                { signal }
            );

            zone.addEventListener(
                'drop',
                () => {
                    zone.classList.remove('is-drag-over');
                },
                { signal }
            );
        }

        const clearAll = () => {
            for (const zone of zones) zone.classList.remove('is-drag-over');
        };
        globalThis.addEventListener('dragend', clearAll, { signal });
    }

    static #onDragOver(event) {
        event.preventDefault();
    }

    static #onDisciplineDragOver(event) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
    }

    #onDropWeapon = async (event) => {
        await handleWeaponDrop(event, this.item);
    };

    #onDropWeaponSkill = async (event) => {
        await handleWeaponSkillDrop(event, this.item);
    };

    #onDropDiscipline = async (event) => {
        await handleDisciplineDrop(event, this.item);
    };

    #onDropSkill = async (event) => {
        await handleSkillDrop(event, this.item);
    };
}
