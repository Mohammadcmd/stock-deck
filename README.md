# Stock Deck

Inventory for shirts, sweaters, toys and books.
**One Windows laptop** stays at the center as the server. **Android tablets** have the app, keep a full copy of the inventory, and work with **no WiFi** at events. Everything syncs by itself when a tablet comes back in range.

## ⬇ Downloads

| Device | Download |
|---|---|
| 💻 **Center laptop** (Windows) | **[StockDeck.exe](https://github.com/Mohammadcmd/stock-deck/raw/main/download/StockDeck.exe)** |
| 📱 **Tablets** (Android) | **[StockDeck.apk](https://github.com/Mohammadcmd/stock-deck/raw/main/download/StockDeck.apk)** |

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
| Add a new shipment | **Receive shipment**: type each size's count, then **Add to stock** | **⬇ Receive** on the left: tap a size once per piece, then **Review & finish** |
| Take stuff out (sold, given away, damaged) | **Take out** | **⬆ Take out**: tap a size per piece |
| Count the shelf | **Count shelf** | **🔢 Count** |
| Load a big list | **Import spreadsheet** (paste from Excel/Sheets) | **☰ Menu → Import a list** |
| Type lots of numbers | the grid | **⌨ Type**: the same grid as the laptop |
| Add a photo | click the photo box next to a design | open a design, then tap **📷 Add photo** |

**Photos:** take one picture per design (e.g. *Black logo tee*), and every size shows it. Photos are saved on every tablet, so they show at events with no WiFi.

## 4. Events

1. **Before leaving:** on the tablet, tap **🎪 Event**, type the event name, then **Start event & pack items**. Tap each size once for every piece you put in the box, then tap **Take these with me**.
2. **At the event:** tiles show what's **with you**. Items you didn't bring say *"None with you today · 15 at the center"*. Turn on **💵 Quick sell** and each tap on a size = sold 1, with an Undo button.
3. **Back at the center:** the tablet syncs as soon as it's on the WiFi. Tap **🏁 Back at center** to see what sold, then **put leftovers into center stock**.

The laptop shows what each tablet took under **Tablets at events**.

---

### For developers
- `web/`: the app itself (`core.js` handles data, sync and photos; `ui.js` handles the screens). The laptop and the tablets run the same app.
- `server/`: the laptop server in Go, with no dependencies. It keeps an append-only change log (`ops.jsonl`) plus a quick-start snapshot.
- `android/`: a minimal WebView wrapper with no Gradle (built with aapt, dx and apksigner).
- `build.sh`: builds `dist/StockDeck.apk` and `dist/StockDeck.exe` (needs Go and the Debian/Ubuntu `android-sdk-build-tools`, `android-sdk-platform-23` and `dalvik-exchange` packages).
- To build an update that installs over the existing tablet app, sign it with the same `android/stockdeck-release.jks` key. It's kept out of this repo.
