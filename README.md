# Stock Deck

Inventory for shirts, sweaters, toys and books.
**One Windows laptop** stays at the center as the server. **Android tablets** have the app, keep a full copy of the inventory, and work with **no WiFi** at events. Everything syncs by itself when a tablet comes back in range.

## ⬇ Downloads

| Device | Download |
|---|---|
| 💻 **Center laptop** (Windows) | **[StockDeck.exe](https://github.com/Mohammadcmd/stock-deck/raw/main/download/StockDeck.exe)** |
| 📱 **Tablets** (Android) | **[StockDeck.apk](https://github.com/Mohammadcmd/stock-deck/raw/main/download/StockDeck.apk)** |
| 📄 Template to fill in and send | **[stockdeck-template.csv](https://github.com/Mohammadcmd/stock-deck/raw/main/templates/stockdeck-template.csv)** |

On a tablet, open this page in Chrome (`github.com/Mohammadcmd/stock-deck`) and tap **StockDeck.apk**.
Once the laptop is running, a tablet on the center WiFi can also get the app from the laptop at `http://<laptop address>:8080/apk`.

---

## 1. Center laptop

1. Make a folder such as `Documents\StockDeck` and put **StockDeck.exe** in it.
2. Double-click it.
   - If Windows says *"Windows protected your PC"*, click **More info → Run anyway**. It shows this because the app is new and unsigned.
   - If Chrome or Windows says **"Virus detected"**, see [If Windows says it's a virus](#if-windows-says-its-a-virus) below.
   - If the firewall asks, tick **Private networks** and click **Allow**. Tablets can't connect without this.
3. Stock Deck opens in **its own window** (no browser tabs, no black command window). The first time, it also:
   - puts a **Stock Deck** icon on the **Desktop** and in the **Start menu**, and
   - sets itself to **start by itself when the laptop turns on**.
4. **Closing the window doesn't stop it.** Stock Deck keeps running quietly so the tablets can always sync. To open it again, use the Stock Deck icon.
5. The address the tablets need is shown at the bottom left of the window ("Tablets connect to…").
6. **First time only:** tap **Load PACC's inventory** on Home. It fills in everything from the Palestine Day 2026 count (prices included), keeps PACC's older designs in an **Old designs** folder for leaders, and adds Palestine Day 2026, the 9/18 event and the Watermelon Run as past events so packing hints work right away.
7. It opens on **Home**: four big buttons for **Add stock**, **Plan an event**, **See sales** and **Settings**, plus a short **Needs a look** list (today's event, tablets out, items running low, prices missing, stickers to print). Everything else is on the left under **More tools**.

Under **Settings** (bottom of the left menu), you can turn off "start when the laptop turns on", re-make the icons, or **Stop Stock Deck**.

Nothing gets installed. All data (including photos) goes in a `StockDeck-data` folder next to the EXE, with daily backups kept for 30 days. To move to another computer, copy the folder. If you move StockDeck.exe, open it once from its new place, then use **Settings → Re-make icons**.

### If Windows says it's a virus

Stock Deck isn't signed with a paid certificate, so Windows Defender sometimes flags it by mistake (a *false positive*). Version 3.7 removed the things that set it off most often. If it still happens:

1. Open **Windows Security** → **Virus & threat protection** → **Protection history**.
2. Click the Stock Deck entry → **Actions** → **Allow on device** (or **Restore**).
3. Download StockDeck.exe again.

If it keeps happening, add your Stock Deck folder under **Virus & threat protection** → **Manage settings** → **Exclusions** → **Add an exclusion** → **Folder**. You can also report the mistake to Microsoft at https://www.microsoft.com/wdsi/filesubmission (choose *Incorrectly detected as malware*). They usually clear it within a day or two.

To check you have the real file, compare its fingerprint with `exe_sha256` in [download/version.json](download/version.json). In PowerShell, run `Get-FileHash .\StockDeck.exe`.

**Make the address permanent:** in your WiFi router's settings, find **DHCP reservation** (also called *Address reservation* or *Static lease*) and reserve the laptop's current address.

## 2. Tablets

1. Install **StockDeck.apk**. If Android asks, allow **Install unknown apps** for Chrome or Files.
2. Open Stock Deck, type the laptop address (just `192.168.1.50`) and a name like *Tablet 1*, then tap **Connect & download inventory**.

## 3. Everyday use

**Volunteers and leaders.** Tablets ask volunteers one question at a time: *What are they buying?* → *Which one?* → *Which size?* → *Added. Add something else, or pay?* Scanning a tag skips straight to *Added*. At an event, only what's packed shows up. Small buttons at the top do **Swap or return**, **Donation** and **Check stock**. Everything else (receive, take out, count, type numbers, packing, settings) is under **Leader**: tap it and enter the tablet PIN. Tap **Done** when you finish, or it locks by itself after 15 minutes without use.

| I want to… | Laptop | Tablet |
|---|---|---|
| Add a new shipment | **Receive shipment**: type each size's count, then **Add to stock** | **Receive**: tap a tile once per piece, then **Review and finish** |
| Take stuff out (given away, damaged) | **Take out** | **Take out** |
| Count the shelf | **Count shelf**, or **Locations → Count this spot** | **Count**, then scan a sticker and type how many |
| Sell something | (sales happen on tablets) | **Sell** (at the center), or just tap items at an event |
| Add something new | **Add** at the top of any folder | the **Add** tile in any folder |
| Load a big list | **Import a list** (paste from Excel or Sheets) | **Menu → Import a list** |

**Folders.** You can put folders inside folders, as many levels as you need. For example: Clothes → Shirts → PACC shirts (or Specialty shirts) → the shirt → the size. To make a folder, use **Add** in any folder and choose **Folder**. To move a folder or design, open its **Settings**. Under **Move into another folder**, pick a folder, or type a new folder name to make one there, then press **Move**. To move an item without sizes, tap it and open **Rename, move or barcode**. Its price, spot and photo move with it.

**Sizes only where they belong.** Clothes have sizes (each design gets S, M, L and so on). Board games, books and toys have one count each. Change this in a folder's **Settings**.

**Prices.** Every item needs a price so the tablets charge the right amount. Set one price on a folder (all Shirts $15) or a design, and override any single item. Sizes never change the price. **Missing prices** on the laptop lists anything without one.

**Locations.** Give a folder, design or item a spot like **3A**, to match your shelf signs. **Locations** shows what's in each spot, and **Count this spot** counts just that shelf.

**Photos.** One per design or item. Every size of a shirt shows the same photo, and the photos are saved on every tablet for use offline.

**Big lists.** Fill in the template (at the top of this page, or **Blank template** on the laptop), then use **Import a list**. Its columns are category, subcategory, folder, item, size, qty, price, location, barcode. Leave the folder column empty when you don't need it. Older files without a folder column still work. Need more levels? Add more columns before the item column. **Export to CSV** gives you a file in the same columns. To fix counts in it and load it back, import it with **Replace**, not **Add to stock**, or every number gets added on top.

## 4. Stickers and the barcode scanner

- Use **Avery 5160** sticker sheets (or any "5160-compatible" sheet): 30 per page, 1" × 2⅝", on a regular printer.
- Each item and size has its own barcode, the same on every sticker for it. The sticker shows the barcode and a short title like *Black logo tee, M*. No price is printed.
- When you receive stock, one sticker per piece is added to **Print stickers** automatically. Items that already have a maker's barcode (books with an ISBN, game boxes) are skipped. You can add extra stickers anytime.
- Print at **100% / Actual size** (not "Fit to page"). If a sheet is partly used, set **Start at sticker number**.
- **USB barcode scanner:** plug it in and scan. It works on any screen. In **Count**, scan one sticker, type how many there are, then scan the next item. In **Receive**, each scan adds one. While selling, each scan adds the item to the sale.

## 5. Selling (checkout)

At an event, or with **Sell** turned on at the center:
1. Tap items (or scan them) to add them to the **Sale** panel, and change quantities there.
2. Press **Checkout**, then choose how they're paying:
   - **Cash:** type what they handed you. Stock Deck shows the change to give back.
   - **Card:** first, a big QR code for the Givebutter page appears. They scan it with their phone camera and pay. Once they've paid, tap **They paid. Take a photo of their phone**, then take a photo of their payment confirmation. **Show the code again** goes back to the QR code. The sale can't be finished, and no other sale can start, until that photo is taken.
3. Each checkout is saved as one transaction: time, items bought, total, cash or card, cash given and change, the confirmation photo, and how many of each item are left.

**Discounts.** At checkout, tap one discount (one per sale). Set them up on the laptop under **Discounts**: a name, a percent, and whether it works on everything or only one folder (for example only Shirts). Change them any time.

**Donations.** At checkout, tap **Round up**, **+$1**, **+$5** or **Other**. With an empty sale, **Just a donation** takes a donation on its own. Donations show on each transaction and in each event's results.

**Swaps and returns** (like a shirt that runs small): tap **Swap or return**, tap what they're bringing back, then tap what they're taking instead. Checkout shows the difference: collect it, give it back, or **Finish the swap** if it's even. Brought-back items go back into stock.

The laptop shows every checkout under **Transactions**. To change the card link, go to **Settings → Card payment link**.

## 6. Events

Tablets open on *"What event is this for?"*, which lists today's and upcoming events. To work at the center instead, tap **Inventory**. The tablet asks again the next time the app is opened. To pick an event later, tap **Event** on the side.

1. **Plan events on the laptop** under **Events** (name and date).
2. **On the day,** pick the event on the tablet, tap each piece you put in the box (each item shows *Bring about N*, based on what sold at your last few events), then tap **Take these with me**. Not on the list? Tap **Make event**, type its name and tap **Start**. It's made for today, and you go straight to packing.
3. **At the event** you don't need WiFi. Tiles show what's with you, and items you didn't bring say *"None with you today."*
4. **Back at the center:** the tablet syncs when it's on the WiFi. A leader taps **Back at center**. The first screen shows how it went: pieces sold, cash, card, total and the best seller, plus how much should be in the cash envelope. Tap **Next: put things back** to see every leftover grouped by its shelf spot, then **Everything's back. Finish the event**.

Each event's results (sold, cash, card, total, best seller, busiest hour, every item) are on the laptop under **Events** and in the Google Sheet.

## 7. Getting around, deleting, refreshing

- **Back:** the big **Back** button at the bottom left, the tablet's own back button, or swipe in from the left edge of the screen.
- **Refresh:** at the top of any screen, pull down and let go. The tablet syncs with the laptop right away. On the laptop, click the **Synced** dot.
- **Delete:**
  - An item or size: tap it, then **Delete** at the bottom.
  - On the laptop, the trash can at the end of each row deletes that design (all its sizes) or item.
  - A whole folder: open its **Settings**.
  - A planned event: open it under **Events**.
  - Something in the sale: the trash can next to it.
  - A finished checkout: on the laptop under **Transactions**, click **Delete**. Its pieces go back into stock and the money comes off the reports. Refund a card payment on Givebutter yourself.

## 8. Tablet PIN

On the laptop, go to **Settings → Set a tablet PIN**. The tablets then ask for it when Stock Deck opens and after 15 minutes without use. The laptop never asks. The PIN isn't stored in this repo.

## Updates

The laptop checks this GitHub page every 6 hours. When a newer version is here, it downloads it, checks it against the fingerprint in `download/version.json`, swaps it in and restarts. This takes a few seconds and waits until nobody is in the middle of a sale. The old copy is kept as `StockDeck.old.exe` next to it. You can turn this off or **Check now** in **Settings → Updates** on the laptop.

Tablets get their update from the laptop. When it has a newer tablet app, the tablet shows **Update the app**. Tap it, then **Install** when Android asks. The first time, Android may ask you to allow Stock Deck to install apps.

Laptops already on 3.5 or later update to 3.13 by themselves. Then their tablets show **Update the app**.

*One-time step:* laptops and tablets running a version older than 3.5 don't have the updater yet. Download and install this version by hand once; after that it updates itself.

## Where the data lives

Everything is saved **on the laptop itself**, in the `StockDeck-data` folder next to StockDeck.exe:
- every change, in order (`ops.jsonl`)
- a quick-start copy (`state.json`)
- the photos
- a daily backup kept for 30 days

Nothing needs the internet. Each tablet also keeps its own full copy, so it works with no WiFi.

## Google Sheet backup and reports (recommended)

On the laptop, click **Google Sheet backup** in the sidebar and follow the 4 steps there. You make a sheet, paste a small script, deploy it, and paste its address back into Stock Deck. After that the sheet updates by itself about 10 seconds after any change.

The sheet gets these tabs: **Inventory**, **Transactions**, **Order more** (selling fast and will run out in about 2 weeks), **Sales**, **Not selling**, **Sales by month**, **Events** (every event and its totals, by date with the newest at the bottom), **At events**, **Recent changes**, and **one tab per event**. Each new event's tab is added at the end. Each event's tab shows only on the event day and is hidden before and after, so nothing is lost. Use the sheet's **Stock Deck** menu to show them all.

**Editing in the sheet:** in the **Inventory** tab you can change **qty**, **price** or **location**, and Stock Deck picks it up within about 30 seconds. A changed qty adds or takes away the difference, so a sale made at the same moment isn't lost. To add something new, type a row at the bottom and **fill in qty last**; rows without a qty are left alone. The Inventory tab uses the same columns as the template (category, subcategory, folder, item, size, and so on), so a new row is filled in the same way. Deleting rows in the sheet does nothing, so delete in Stock Deck. Edits show in History as made by "Google Sheet".

**Already set up the sheet?** The script changed again in 3.6. Paste the new one from `templates/google-sheet-backup.gs` over the old one, then redeploy: **Deploy → Manage deployments → Edit → New version**.

If the laptop ever breaks: open the sheet, go to **File → Download → CSV** on the *Inventory* tab, then **Import a list → Replace** on the new laptop.
The script is also in this repo: `templates/google-sheet-backup.gs`.

---

### For developers
- `web/`: the app itself (`core.js` handles data, sync and photos; `ui.js` handles the screens). The laptop and the tablets run the same app.
- `server/`: the laptop server in Go, with no dependencies. It keeps an append-only change log (`ops.jsonl`) plus a quick-start snapshot.
- `android/`: a minimal WebView wrapper with no Gradle (built with aapt, dx and apksigner).
- `build.sh`: builds `dist/StockDeck.apk` and `dist/StockDeck.exe` (needs Go and the Debian/Ubuntu `android-sdk-build-tools`, `android-sdk-platform-23`, `dalvik-exchange` and `binutils-mingw-w64-x86-64` packages). The last one adds the EXE's name, version and icon (from `server/winres/`), which also makes antivirus less likely to flag it.

### Releasing an update
1. Raise the number in `VERSION`. If you want, also change `VERSION_NAME`, the version people see (like 3.6).
2. Run `./build.sh`.
3. Copy `dist/StockDeck.exe`, `dist/StockDeck.apk` and `dist/version.json` into `download/`.
4. Commit and push to `main`.

Laptops only update when `VERSION` is higher than the one they have. The tablet app must always be signed with the same key, `android/stockdeck-release.jks`, or tablets can't install the update. The key is kept out of this repo, so keep a safe copy. If it's missing, `build.sh` makes a new one, and tablets won't install that build.
