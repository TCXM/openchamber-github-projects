# GitHub Projects for OpenChamber

A GitHub Projects v2 extension for OpenChamber 2.8.1 and later. Open a
personal or organization project from the grouped directory. Pin frequently
used projects to the top. Use **Open by link**
at the bottom of the page for a shared project or a specific saved view. The extension
reads project items, saved views, filters,
custom fields, and archived items directly from GitHub. Issue, pull request,
and draft descriptions open inside OpenChamber.

Use the external-link button next to any project, including a pinned one, to
open its native GitHub page through OpenChamber's link-opening preference.

The extension focuses on day-to-day item work, such as comments and status
updates. Project settings and saved view configuration are managed on GitHub.

## Screenshots

![A GitHub Projects board in OpenChamber with Backlog, Todo, In progress, and Done columns](docs/screenshots/project-board.png)

**Project board.** Switch between saved views, filter cards, and add an item at the bottom of a column.

![An issue drawer with a Markdown checklist, activity, a comment editor, and editable project fields](docs/screenshots/issue-detail.png)

**Issue detail.** Read the discussion and update the checklist, comments, status, or project fields without leaving the board.

Both screenshots use demo data.

## Install

1. Install [GitHub CLI](https://cli.github.com/) and sign in with `gh auth login`
   on the machine and account running the OpenChamber server. The OAuth
   `read:project` scope is enough for browsing. To change project fields or items,
   grant `project` to the server's `gh` login:

   ```bash
   gh auth refresh -h github.com -s project
   gh project list --limit 1
   ```

   Private repositories and organization SSO still require access through that
   same account. The extension does not request, read, or store a GitHub token;
   it runs `gh api graphql` on the server. Everyone who can use this extension
   on that OpenChamber instance reads and, if the GitHub account has write
   access, edits through the same `gh` identity.
2. In OpenChamber **Settings → Extensions**, paste this repository's HTTPS URL
   into **Folder, ZIP, or URL**, select **Add**, then approve the local service
   that runs `gh`. The repository includes the built panel; no local build is
   needed.
3. Open **GitHub Projects** from
   the sidebar's extension pages menu, or **More** in the mobile sessions list.

For local development, run `npm ci`, `npm run build`, and `npm test`, then add
the checkout's absolute path in **Settings → Extensions** instead of its URL.

[Install in OpenChamber Desktop](openchamber://extensions/install?url=https%3A%2F%2Fgithub.com%2FTCXM%2Fopenchamber-github-projects)

## View behavior

- The server keeps a bounded, account-specific in-memory copy of recently
  opened views and items. It shows the last successful copy while checking
  GitHub, replaces the view only when it changes, and retains it on temporary
  failures. Manual refresh waits for GitHub; edits invalidate cached reads.
- GitHub evaluates the filter syntax, including a saved view's original filter.
  The filter runs as you type; press Enter to apply it immediately.
- To add a draft, type a title in the last row of a table or at the bottom of a
  board column and press Enter. Drafts created in single-select columns inherit
  the column value and open in the item drawer. Paste a GitHub issue or pull
  request URL into the same row to add an existing item.
- Edit draft titles and Markdown descriptions in place. To convert a draft
  without removing it from the project, choose **Convert to issue** in the
  row, card, or item detail menu and select a repository. Search starts with
  linked repositories and the project's owner, then includes your account and
  organizations. Enter `owner/repository` to look up an exact match, or choose
  **Search all GitHub** to broaden the search.
- Projects open in the first saved view, or in the requested view when a view
  link is supplied and still exists. Tabs show only GitHub's saved views.
  Projects without saved views show their items without a view tab.
  Saved views supply their visible columns and layout.
  Boards use GitHub's configured column field and its colors and descriptions.
  Swimlanes and saved sort order are not reproduced.
  Roadmaps open as a table.
- Pagination is explicit. In a table or board, counts show how many GitHub
  results have been loaded. Open item details to see all of its loaded field
  values, including fields outside the selected view. Long multi-value fields
  such as labels show a preview.
- With write access, edit item fields, create or edit drafts, add existing
  issues and PRs, and archive, restore or remove items. Drag active cards to
  reorder them within a board column, drag between single-select columns, or edit
  the field in the item drawer. Layout, grouping, and filters can be adjusted
  while browsing without changing the saved view on GitHub.
- A board drop moves the card immediately while GitHub saves the field.
  Unconfirmed writes roll back that card. Filtered views recheck membership
  in the background, keeping the board and scroll position visible.
- Issue and pull request timelines support Markdown comments, preview, quote
  replies, mentions, and issue references. GitHub saved replies require the
  `read:user` OAuth scope. Upload attachments from the item page on GitHub.
- Close or reopen an issue beside the comment button. Archive, restore, and
  removal act on the project item and are in the drawer's top-right menu.

## License

[MIT](LICENSE). The project icon uses [GitHub Octicons](LICENSE-OCTICONS).
