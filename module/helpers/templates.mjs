/**
 * Define a set of template paths to pre-load
 */
export const preloadHandlebarsTemplates = async function () {
    // Define template paths as an array of strings
    const templatePaths = [
        'systems/sla-industries/templates/actor/parts/stats.hbs',
        'systems/sla-industries/templates/actor/parts/vitals-strip.hbs',
        'systems/sla-industries/templates/actor/parts/skills.hbs',
        'systems/sla-industries/templates/actor/parts/secondary.hbs',
        'systems/sla-industries/templates/actor/parts/wounds.hbs',
        'systems/sla-industries/templates/actor/parts/disciplines.hbs',
        'systems/sla-industries/templates/chat/chat-weapon-rolls.hbs',
        'systems/sla-industries/templates/chat/chat-damage.hbs',
        'systems/sla-industries/templates/actor/parts/header-card.hbs',
        'systems/sla-industries/templates/actor/parts/main-tab.hbs',
        'systems/sla-industries/templates/actor/parts/inventory-tab.hbs',
        'systems/sla-industries/templates/actor/parts/effects-tab.hbs',
        'systems/sla-industries/templates/actor/parts/stat-row.hbs',
        'systems/sla-industries/templates/actor/parts/traits-tab.hbs',
        'systems/sla-industries/templates/actor/parts/notes-tab.hbs',
        'systems/sla-industries/templates/actor/parts/ledger-tab.hbs',
        'systems/sla-industries/templates/actor/parts/ledger-history.hbs',
        'systems/sla-industries/templates/item/parts/item-catalogue.hbs',
        'systems/sla-industries/templates/item/parts/item-weight-cost-qty.hbs',
        'systems/sla-industries/templates/item/parts/item-weapon.hbs',
        'systems/sla-industries/templates/item/parts/item-armor.hbs',
        'systems/sla-industries/templates/item/parts/item-magazine.hbs',
        'systems/sla-industries/templates/item/parts/item-drug.hbs',
        'systems/sla-industries/templates/item/parts/item-toxicant.hbs',
        'systems/sla-industries/templates/item/parts/item-effects.hbs',
        'systems/sla-industries/templates/item/parts/item-skill.hbs',
        'systems/sla-industries/templates/item/parts/item-trait.hbs',
        'systems/sla-industries/templates/item/parts/item-item.hbs',
        'systems/sla-industries/templates/item/parts/item-discipline.hbs',
        'systems/sla-industries/templates/item/parts/item-ebb-formula.hbs',
        'systems/sla-industries/templates/item/parts/item-species.hbs',
        'systems/sla-industries/templates/item/parts/item-package.hbs',
        'systems/sla-industries/templates/item/parts/item-blueprint-news.hbs',
        'systems/sla-industries/templates/item/parts/item-dossier-skills.hbs',
        'systems/sla-industries/templates/actor/parts/combat-tab.hbs',
        'systems/sla-industries/templates/actor/parts/ebb-tab.hbs',
        'systems/sla-industries/templates/chat/chat-damage-result.hbs',
        'systems/sla-industries/templates/actor/parts/combat-loadout.hbs',
        'systems/sla-industries/templates/item/parts/item-explosive.hbs',
        'systems/sla-industries/templates/item/item-sheet-v2.hbs',
        'systems/sla-industries/templates/actor/actor-sheet-v2.hbs',
        'systems/sla-industries/templates/actor/actor-npc-sheet-v2.hbs',
        'systems/sla-industries/templates/actor/actor-vehicle-sheet-v2.hbs',
        'systems/sla-industries/templates/chat/reload.hbs',
        'systems/sla-industries/templates/dialogs/simple-content-dialog.hbs',
        'systems/sla-industries/templates/dialogs/xp-dialog.hbs',
        'systems/sla-industries/templates/dialogs/game-clock.hbs',
        'systems/sla-industries/templates/apps/combat-hud.hbs'
    ];

    // Load the template parts
    return foundry.applications.handlebars.loadTemplates(templatePaths);
};
