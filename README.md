# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Attaching a source to a data group

Every group, including Seed, requires at least one
`relationships.source_http_request_has_source_document` entry. It links to a relationship
whose `from` points to a `source_http_request` and whose `to` points to a captured
`source_document`. A request alone or a link from `work` is insufficient.

In linked DAG-JSON, use a single-key IPLD link for every relationship and both endpoints.
For example, the source in the Seed example points to the following relationship.

```json
{
  "from": { "/": "bafkreiclzax4zpwtus6cip5hunqke5xt27h2yexhalu2zczvcn7km5if6m" },
  "to": { "/": "bafkreia65u62jwlql3mvsn3k3jvhbjoznkatsrteqpdlxw32r3xww5rpqi" }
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
publishing this catalog. Coordinate Seed migration with producers. The property CID is
the hash of Seed. For a stable identity, retain the initial request and capture on Seed
and attach subsequent captures to the group being refreshed. Adding the initial link
to an existing Seed changes its property CID once.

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
