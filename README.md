# TroveTab

TroveTab is a local-first, zero-tracking new tab extension for Chrome and Edge. It displays your browser’s native bookmarks without a separate account or bookmark library.

## Preview

![Panoramic Collection with example bookmark folders](docs/preview/panoramic-collection.png)

![Classic Navigation with example bookmarks](docs/preview/classic-navigation.png)

## Features

- Switch between Classic Navigation and Panoramic Collection. Browse folders, view bookmarks as a grid or list in Classic Navigation, or reorder folder cards in Panoramic Collection.
- Filter bookmarks as you type, or press Enter to search with your browser’s default search engine.
- Right-click a folder to open its bookmarks in background tabs. TroveTab asks for confirmation before opening more than 20.
- Customize the layout, choose a built-in background or upload a local wallpaper, and export or import your settings as JSON.

## Permissions and local data

- `bookmarks` reads titles, URLs, and folder structure from your browser. Display settings stay in the extension’s local storage, while the browser remains responsible for bookmark storage and sync.
- `favicon` displays icons from the browser’s favicon service.
- `search` sends a search you submit to the browser’s default search engine.

TroveTab includes no analytics or telemetry. The default background is bundled. To load recommendations, open **Settings → Wallpaper**, choose **Reload Thumbnails** or **Retry**, and grant optional access to Bing. With permission granted, opening the wallpaper panel can refresh recommendations. Your browser can also fetch a selected Bing wallpaper again on a new tab. Restoring settings with a legacy Picsum wallpaper can load that image from Picsum. Wallpaper providers receive ordinary request data such as your IP address.

## Install

- [Chrome Web Store](https://chromewebstore.google.com/detail/trovetab/ipggifdfodlpgeclcnkpgelmjgllpnlp)
- [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/fibadakenmmgehbfcdedhgmjmefcoggl)

### Load unpacked from source

1. Download and extract the source, or clone this repository.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.
4. Open a new tab.

## License

[MIT](LICENSE)

## More Projects

[Palworld Endgame Handbook](https://palworldendgame.com/) — Palworld breeding calculator, passive skill planner, and endgame handbook.
