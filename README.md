<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

<div align=center>
<kbd>
<img src="favicon.svg" height="125px"/>
</kbd></br>

# seechen.github.io

[Visit the site](#0-visit-my-sites)</br>
[Introduction](#1-introduction)</br>
[Features](#2-features)</br>
[Technology](#3-technology-used)</br>
[Sitemap](#4-sitemap)</br>
[Update Log](#5-update-log)</br>
[Verification](#6-verification)</br>
[License](#7-license)</br>

</div>

## 0. Visit My sites
> You can visit the site at [seechen.com](https://seechen.com).

## 1. Introduction
This website is hosted on Github Pages (github.io) and developed using HTML5 + CSS3 + Native JavaScript.

It is a Single Page Application (SPA), with all code available in the [Github repository](https://github.com/SeeChen/seechen.github.io/). All of the implementation has been independently completed by the author. While no open-source libraries were directly used, certain solutions were adapted from forum discussions and optimized for the website’s specific logic (some optimizations might still require refinement). Additionally, AI tools were occasionally leveraged to assist with code improvements and debugging.

The repository for this project was initially created on August 25, 2021, and has recently undergone significant updates.

This website serves as a personal challenge for the author to explore and understand modern JavaScript and CSS features. The current objective is to develop and maintain the entire website solely with native JavaScript and CSS, without relying on any frameworks or external libraries.

If you have any suggestions or ideas for improvement, please feel free to visit my Github repository and submit an [Issue](https://github.com/SeeChen/seechen.github.io/issues). Your feedback and support would be greatly appreciated!

## 2. Features
### 2.1 Multi-Language
> The site currently supports English and Chinese, with more languages to be added in the future.

### 2.2 Routing in Static Websites
> All access states are handled using route.js. This operation mimics the behavior of a back-end system.

***To view the currently assigned paths, check the [Sitemap](#4-sitemap).***

### 2.3 Pseudo Dynamic Website
> All data is stored as static files (e.g., JSON, TXT, etc.) in a GitHub repository. The content is fetched and parsed only when the relevant data is accessed, simulating a front-end and back-end interaction.

## 3. Technology Used
> This project utilizes several modern technologies to enhance performance and user experience. Below is a list of key technologies employed in the development of this static website.

### 3.1  Virtual DOM (虚拟 DOM)
The Virtual DOM is used to optimize the rendering process. It allows for a lightweight, in-memory representation of the UI, reducing the need for full-page reloads. By minimizing direct manipulation of the actual DOM, the performance is significantly improved.

In this project, new content is fetched and compared with the old content to identify the differences (or "diffs"). Only the necessary changes are then rendered, reducing the overhead of directly manipulating the DOM and improving efficiency.

The related code can be found in [vDom.js](src/js/core/vDom.js) and [page-manager.js](src/js/core/page-manager.js).

### 3.2 Event Bus (事件总线)
The Event Bus is used to manage communication between different components of the website. It provides a centralized system for emitting and listening to events across the entire application, which promotes a decoupled and scalable architecture.

Additionally, because this website uses the SPA (Single Page Application) model, without an Event Bus, managing all events directly can lead to excessive background listeners, which may degrade performance. By using the Event Bus, when switching between "different pages," events that no longer need to be listened to can be unsubscribed immediately, reducing performance overhead.

### 3.3 GPU Acceleration (GPU 加速)
By utilizing the `will-change` property in CSS, GPU acceleration allows the website to leverage hardware capabilities to render complex animations and graphics more efficiently. This results in smoother user interactions and improved visual performance, especially for intensive animations or transitions.

### 3.4 animation-timeline
The `animation-timeline` property allows for advanced sequencing of animations, providing precise control over the timing and order of visual effects. This capability helps create engaging and dynamic user experiences by allowing animations to be synchronized more effectively.

Compared to JavaScript-controlled animations, this feature is rendered directly by the browser’s rendering engine. As a result, the browser has more control over memory allocation and rendering processes, significantly improving animation performance without the need for JavaScript event listeners. This offloads animation handling to the browser’s optimized rendering pipeline, reducing performance overhead.

However, the main drawback of this property is that it is not yet fully supported across all browsers, leading to potential issues such as page crashes or visual inconsistencies in unsupported browsers.

### 3.5 @starting-style
The `@starting-style` directive is used to define the initial styles of elements before any transitions or animations occur. This ensures that elements have a well-defined starting state, preventing layout shifts or visual glitches during the animation sequence.

The advantages and disadvantages of this property are similar to those of the `animation-timeline` property, so they will not be discussed further here.

### 3.6 Pre-loading (资源预加载)
Pre-loading is used to load essential assets (such as images, fonts, and scripts) before they are requested by the user. This reduces waiting times and ensures a faster, smoother user experience, ultimately providing a higher-quality user interaction.

In the future, I'll optimizations for resource requests will be implemented to continue improving performance.

### 3.7 Event Delegation (事件委托)
In situations where multiple child elements need to listen for events, event delegation is used to attach a single event listener to the parent element. By checking `event.target`, the event can be triggered on the appropriate child element. This approach helps reduce the number of event listeners, minimizing memory usage and improving performance. As a result, it can help reduce the chances of lag or performance issues, particularly in cases with many child elements or dynamic content.

### 3.8 Routing on static hosts (静态网站中的路由管理)

[`index.html`](index.html) is the source document. [`spa.html`](spa.html) retains the original SPA bookmark. GitHub Pages serves [`404.html`](404.html) for paths without a matching file. All three documents start the same application with root-relative resources. The router reads the original URL, including the query string. Page-specific code can scroll to a fragment once the content is ready. Unrecognized URLs render a localized 404 page.

Sync the two copies from `index.html` in [Studio](scripts/studio/README.md) after changing the document. The [entry tests](scripts/tests/entry.test.mjs) enforce this contract. Serving the repository directly can return HTTP 404 for valid client-side routes. Studio's static ZIP includes an `index.html` in each published route directory so that static hosts can serve those pages directly.

### 3.9 Markdown to Virtual DOM (vDOM) implementation

Articles and About use the [native Markdown renderer](src/js/components/markdown.js). It produces layout nodes and treats raw HTML as text. See the [authoring guide](public/data/pages/articles/README.md) for syntax, configuration and examples.

### 3.10 Local authoring

Run `py -3.11 -B scripts/studio/server.py` on Windows or `python3.11 -B scripts/studio/server.py` on other platforms. [Studio](scripts/studio/README.md) prepares local drafts, serves a preview, runs checks and exports the static site. Generated drafts survive a restart. GitHub Pages publishes the root of `main` directly. Keep [CNAME](CNAME) and [Pages configuration](_config.yml) in the release. Files committed to a public repository remain accessible even when excluded from Pages.

For independent deployments, the optional combined release contains a deployable site ZIP, a separate local Studio ZIP, and a version manifest with SHA-256 hashes. Deploy only the site ZIP. See the [installation guide](scripts/studio/INSTALL.md) and [Studio settings](scripts/studio/settings.json).

## 4. Sitemap

The [site manifest](public/config/site-manifest.json) defines the route patterns and aliases.

| Page | Addresses |
| --- | --- |
| Home | `/`, `/spa.html` and previous Home bookmarks |
| Travel | `/travel`, `/travel/:areaId`, `/travel/:areaId/:subdivisionId` and `/travel/:areaId/:subdivisionId/photo/:photoId` |
| Projects | `/projects` and `/projects/:slug` for projects with stories |
| Articles | `/articles`, `/articles?collection=:id` and `/articles/:slug` |
| About | `/about` and its section fragments |

Legacy Lens addresses resolve to Travel. Services addresses resolve to Projects.

## 5. Update Log
### 19 NOV 2024
### Basic
0. The interface has been updated to make the user experience smoother, smooth like butter.
1. The new interface looks more refreshing and more beautiful!
2. The new operating logic is developed using single-page application (SPA).
3. Let us bid farewell to the old version that worked for us for a few days.
4. Ah~~ Finally I don't have to read the garbage written by someone unknown (it's laggy, the code is not optimized, and it's bloated, ugh!)🌚. Cool! Cool!! Cool!!!
5. SeeChen Lee is so Handsome.
6. Completely abandon all frameworks and use native JavaScript to implement all functions.

### 25 AUG 2021
### Basic
0. Create this repository.

### Added
0. index.html

## 6. Verification

From the repository root, use Node 20+ and Python 3.11+ with the [Studio dependencies](scripts/studio/README.md).

```powershell
$tests = Get-ChildItem -Path 'scripts/tests/*.test.mjs' -File | Sort-Object Name | Select-Object -ExpandProperty FullName
node --experimental-default-type=module --test @tests
py -3.11 -B -X utf8 -m unittest discover -s scripts/studio -v
```

## 7. License
The site's code, interface configuration and documentation use the [MIT + No Capture License (MITNC-1.1)](./LICENSE) &copy; 2024–2026 [LEE SEE CHEN](https://github.com/SeeChen). This source-available license also covers articles and illustrations marked `LicenseRef-MITNC-1.1`.

Third-party assets, including fonts, retain their own licenses.
