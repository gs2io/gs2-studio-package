# foundation-economy-currency

An in-game currency (coins) in GS2 Money2 wallets, with free and paid balances kept apart. Each wallet slot is one
balance; a `Wallet` row's id is its slot as a decimal string (slot 0 is `"0"`).

## In the DSL

- Using the wallet as it is needs no row and no UI: declare the dependency and call its transforms.
  - `DepositFreeCurrency` gives free coins (a reward), `DepositCurrency` gives paid coins at a price.
  - `WithdrawCurrency` spends free coins first and then paid ones (`paidOnly: true` spends paid only);
    `WithdrawPaidCurrency` spends paid coins only.
  - These four take the wallet `slot`. Use one slot for the game's coins and the same slot in the game.
- Append them to another package's action lists in an overlay, such as a quest's `completeAcquireActions` or a shop
  product's `consumeActions`, with `currency.transformCall(...)`.

## In the game

- Place a `WalletHandler` whose Inspector field `_slot` is the slot (`0` for slot 0), and put the package's labels
  below it: `WalletFreeBalanceLabel`, `WalletPaidBalanceLabel`, and `WalletTotalBalanceLabel`, which shows free and
  paid together, the amount `WithdrawCurrency` can spend.
- When a type has labels for the parts of one amount and one for their total, show the total unless the user asks for
  a part: here `WalletTotalBalanceLabel`, not the free or paid balance alone.
- To allow a button only while the player can pay, read the same row from an `interactable` on the button's type:
  `UiCond.gte(UiSource.rowProp(currency.type("Wallet"), "0", "total"), UiSource.prop("<price>"))`.
