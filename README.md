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
   - If the firewall asks, tick **Private networks** and click **Allow**. Tablets can't connect without this.
3. Stock Deck opens in **its own window** (no browser tabs, no black command window). The first time, it also:
   - puts a **Stock Deck** icon on the **Desktop** and in the **Start menu**, and
   - sets itself to **start by itself when the laptop turns on**.
4. **Closing the window doesn't stop it.** Stock Deck keeps running quietly so the tablets can always sync. To open it again, use the Stock Deck icon.
5. The address the tablets need is shown at the bottom left of the window ("Tablets connect to…").

Under **Settings** (bottom of the left menu), you can turn off "start when the laptop turns on", re-make the icons, or **Stop Stock Deck**.

Nothing gets installed. All data (including photos) goes in a `StockDeck-data` folder next to the EXE, with daily backups kept for 30 days. To move to another computer, copy the folder. If you move StockDeck.exe, open it once from its new place, then use **Settings → Re-make icons**.

**Make the address permanent:** in your WiFi router's settings, find **DHCP reservation** (also called *Address reservation* or *Static lease*) and reserve the laptop's current address.

## 2. Tablets

1. Install **StockDeck.apk**. If Android asks, allow **Install unknown apps** for Chrome or Files.
2. Open Stock Deck, type the laptop address (just `192.168.1.50`) and a name like *Tablet 1*, then tap **Connect & download inventory**.

## 3. Everyday use

| I want to… | Laptop | Tablet |
|---|---|---|
| Add a new shipment | **Receive shipment**: type each size's count, then **Add to stock** | **Receive** on the left: tap a tile once per piece, then **Review and finish** |
| Take stuff out (sold, given away, damaged) | **Take out** | **Take out** |
| Count the shelf | **Count shelf** | **Count** |
| Add something new | **Add** at the top of any folder | the **Add** tile in any folder |
| Load a big list | **Import a list** (paste from Excel or Sheets) | **Menu → Import a list** |
| Add a photo | click the photo box next to an item | open it, then tap the photo |

**Sizes only where they belong.** When you make a category, Stock Deck asks whether things in it come in sizes. Clothes do: each design (like *Black logo tee*) gets S, M, L and so on. Board games, books and toys don't: each item has one count. Stock Deck guesses from the name, and you can change it under the folder's **Settings**.

**Photos:** take one picture per design or item. Every size of a shirt shows the same photo. Photos are saved on every tablet, so they show at events with no WiFi.

**Template:** use **Blank template** (laptop sidebar, or **Menu** on a tablet) to download a CSV you can send to anyone. They fill in one row per item, and you bring it back with **Import a list**.
Columns: `category, subcategory, item, size, qty, barcode`. For board games, books and toys, leave the size empty.

## Where the data lives

Everything is saved **on the laptop itself**, in the `StockDeck-data` folder next to StockDeck.exe:
- every change, in order (`ops.jsonl`)
- a quick-start copy (`state.json`)
- the photos
- a daily backup kept for 30 days

Nothing needs the internet. Each tablet also keeps its own full copy, so it works with no WiFi.

## Google Sheet backup (optional, recommended)

On the laptop, click **Google Sheet backup** in the sidebar and follow the 4 steps there. You make a sheet, paste a small script, deploy it, and paste its address back into Stock Deck. After that the sheet updates by itself about 10 seconds after any change.

If the laptop ever breaks: open the sheet, go to **File → Download → CSV** on the *Inventory* tab, then **Import a list → Replace** on the new laptop.
The script is also in this repo: `templates/google-sheet-backup.gs`.

## 4. Events

1. **Before leaving:** on the tablet, tap **Event**, type the event name, then **Start event & pack items**. Tap each size once for every piece you put in the box, then tap **Take these with me**.
2. **At the event:** tiles show what's **with you**. Items you didn't bring say *"None with you today. 15 at the center"*. Turn on **Quick sell** and each tap on a tile sells one, with an Undo button.
3. **Back at the center:** the tablet syncs as soon as it's on the WiFi. Tap **Back at center** to see what sold, then **put leftovers into center stock**.

The laptop shows what each tablet took under **Tablets at events**.

---

### For developers
- `web/`: the app itself (`core.js` handles data, sync and photos; `ui.js` handles the screens). The laptop and the tablets run the same app.
- `server/`: the laptop server in Go, with no dependencies. It keeps an append-only change log (`ops.jsonl`) plus a quick-start snapshot.
- `android/`: a minimal WebView wrapper with no Gradle (built with aapt, dx and apksigner).
- `build.sh`: builds `dist/StockDeck.apk` and `dist/StockDeck.exe` (needs Go and the Debian/Ubuntu `android-sdk-build-tools`, `android-sdk-platform-23` and `dalvik-exchange` packages).
- To build an update that installs over the existing tablet app, sign it with the same `android/stockdeck-release.jks` key. It's kept out of this repo.
