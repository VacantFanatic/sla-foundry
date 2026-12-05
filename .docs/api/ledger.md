# API: ledger

`game.sla.ledger.*` and `game.sla.openLedger`. Index: [API.md](../API.md).

## `game.sla.ledger.*`

**Added in:** 2.25.0

Amounts are in the line's own currency (`credits` or `unis`); 10 unis = 1 credit. Every call writes balances and ledger lines in one `actor.update`.

| Function                                                        | Who         | Summary                                                                                                                                             |
| --------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `addEarning(actor, {amount, currency, description})`            | GM          | Earning line; credit earnings also write a debt-payment line when auto-pay is on                                                                    |
| `payDebt(actor, {amount, description})`                         | GM          | Manual debt payment from credits (capped by credits and debt)                                                                                       |
| `adjust(actor, {amount, currency, description})`                | GM          | Signed adjustment; never repays debt                                                                                                                |
| `logPurchase(actor, {amount, currency, category, description})` | GM or owner | Purchase; shortfall is converted from the other currency; blocked if combined is short. Players are relayed to the active GM over the system socket |
| `convertCurrency(actor, {from, amount})`                        | GM or owner | Convert at 10 unis = 1 credit                                                                                                                       |
| `reverseEntry(actor, entryId)`                                  | GM          | Appends a reversal line; the original stays (`reversedBy`)                                                                                          |
| `completeBpn(item, [{actor, amount}])`                          | GM          | Pays the BPN reward in its payout currency, then marks it completed                                                                                 |
| `updateEntry(actor, entryId, patch)`                            | GM          | Edit note/category and (unless undone) amount/currency; balances follow the change                                                                  |
| `removeEntry(actor, entryId)`                                   | GM          | Delete a line (its reversal goes with it); balances are recalculated                                                                                |
| `setAutoPay(boolean)`                                           | GM          | Sets the `moneyDebtAutoPay` world setting                                                                                                           |

When the Debt trait is on a character and `finance.debt` reaches 0, a message asks the table to remove the trait (never automatic).

Balance changes made outside the ledger (Item Piles, macros) are caught by a `preUpdateActor` guard and recorded: a drop is a `purchase`, a rise an `adjustment` (never an earning).

## `game.sla.openLedger(actor)`

**Added in:** 2.25.0. Opens the character's ledger window (also the **Ledger** button in the sheet's finance box; the GM scene-control button asks which character). The GM sees the whole ledger and can add, edit, delete and undo lines. The owning player sees purchase tracking: log a purchase, where the money went by category, and purchase history. Conversion is a pop-up from either view.
