# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Attaching a source to a data group

Every group except Seed requires at least one
`relationships.source_http_request_has_source_document` entry. It links to a relationship
whose `from` points to a `source_http_request` and whose `to` points to a captured
`source_document`. A request alone or a link from `work` is insufficient.

Seed can omit this relationship or set it to `null`. If supplied, the array must contain
at least one valid link. The property CID is the hash of Seed, so attach new captures
to the group being refreshed to keep the property CID stable.

In linked DAG-JSON, use a single-key IPLD link for every relationship and both endpoints.
The County example links to the following relationship.

```json
{
  "from": { "/": "bafkreiclzax4zpwtus6cip5hunqke5xt27h2yexhalu2zczvcn7km5if6m" },
  "to": { "/": "bafkreiguannuyuqcmxizdkj7njn6nptim2bgoooh7j3s64gjkpk7qps6eu" }
}
```

Bare CID strings and inline objects are invalid in the linked layout. The schema checks
the link shape. Register the `cid` format with `isValidCid` to check CID syntax. A CAR validator must also
resolve the links inside the CAR, check each block against its CID and validate the
resolved objects against their schemas. For a packed group, first expand the inline
relationships using the CID keys in its `entities` map. Before hashing, local files can
use links such as `{"/":"./request.json"}`.

This requirement applies per group. It does not establish provenance for each individual
entity or verify the bytes behind a document's external `archive_ipfs_url`.

Upgrade consumers to resolve both object and legacy string schema placeholders before
publishing this catalog.

## Attaching a normalized address to a data group

Every group except Seed requires one link to a `normalized_address`: `loan_has_address` in Mortgage, `property_improvement_has_address`, `business_location_has_address`
and `listing_observation_has_address` where those classes lead the group, and
`property_has_address` everywhere else. The `address` class is gone; `unnormalized_address` stays.
Parcel, legal-location and coordinate fields (`township`, `range`, `section`, `block`, `lot`,
`latitude`, `longitude`) live on `location`. A property reaches it with
`property_has_location`, a single link like `property_has_address`, which every group that requires
`property_has_address` also requires.

## Carrying a source document in a CAR

For a single capture, set `scope` to `individual` and keep the original MIME type.
Set `content_encoding` to `tar.gz` and supply a single IPLD link in `content`.
The link points to the UnixFS file containing the gzip-compressed tar archive.
For example, a mortgage PDF uses

```json
{
  "name": "document",
  "scope": "individual",
  "content_type": "application/pdf",
  "content_encoding": "tar.gz",
  "content": { "/": "bafybeiarp6briejogf4v3odbs3zypuz45fdz3i452oglemjaf4mzbz4f4a" }
}
```

The CAR must include the linked file and all its chunks. The schema checks the link.
Readers verify the archive contains a single file and restore its original bytes.
The capture name identifies its role independently of the filename in the archive.

This schema rejects inline `identity`, `gzip` and `zstd` captures. To migrate an
existing capture, recover its original bytes and store them as the archive's single
file. Hash the archive and replace the old content with the link to its UnixFS root.
The document and each data group that references it will have new CIDs.

PDFs require `individual` scope. Shared county dumps continue to use
`scope: "archive"` and `archive_ipfs_url`, with `content` and `content_encoding` absent or null.

Persist Contract 1.1 accepts scalar content. When mapping a linked capture into Persist,
use the CID string at `content["/"]` as `content` and keep `content_encoding` set to `tar.gz`.
When reconstructing DAG-JSON, wrap that CID in the single-key link shown above.

A loan reaches its PDF through
`loan_has_source_http_request` → `source_http_request_has_source_document`.

The Mortgage group carries its documents this way and no longer has `file`: `loan_has_file`,
`file_has_source_http_request` and `file_has_work` are gone from it, so a Mortgage group that
links a `file` fails validation.

These groups still use `file`, each with a follow-up:

| Group                | Links to `file`                                          | Follow-up                                                     |
| -------------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| County               | `property_has_file`, `deed_has_file`                     | Move deed PDFs to source documents, as Mortgage did           |
| Photo                | `parcel_has_file`                                        | Decide whether images join source documents or keep `file`    |
| Photo Metadata       | `property_has_file`                                      | Follow the Photo decision                                     |
| Property Improvement | `inspection_has_file`, `property_improvement_has_file`   | Move permit and inspection PDFs to source documents           |
| Tax                  | `property_has_file`, `tax_has_file`                      | Move tax-bill PDFs to source documents                        |
| Sales History        | `property_has_file`, `sales_history_has_file`            | Move deed PDFs to source documents, sharing County's approach |
| Sale Availability    | `listing_observation_has_file`                           | Split listing documents from images, following Photo          |

When adding a group to `src/data/lexicon.json`, declare the relationship and include its name in
both `required` and `one_to_many_relationships`. Run `npm run publish:ipfs:dry-run` to check the catalog
without publishing it.

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

The page will reload when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can't go back!**

If you aren't satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you're on your own.

You don't have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn't feel obligated to use this feature. However we understand that this tool wouldn't be useful if you couldn't customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)
