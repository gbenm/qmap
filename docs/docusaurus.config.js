// @ts-check
// Note: type annotations allow type checking and IDEs autocompletion

const { themes } = require("prism-react-renderer")
const githubURL = "https://github.com/gbenm/qmap"

/** @type {import("@docusaurus/types").Config} */
const config = {
  title: "QMAP",
  tagline: "The client chooses the fields, the server sets the limits",
  url: "https://gbenm.github.io",
  baseUrl: "/qmap/",
  trailingSlash: false,
  onBrokenLinks: "throw",
  markdown: {
    hooks: { onBrokenMarkdownLinks: "throw" },
  },
  favicon: "img/favicon.ico",

  // GitHub pages deployment config.
  // If you aren"t using GitHub pages, you don"t need these.
  organizationName: "gbenm", // Usually your GitHub org/user name.
  projectName: "qmap", // Usually your repo name.

  // Even if you don't use internalization, you can use this field to set useful
  // metadata like html lang. For example, if your site is Chinese, you may want
  // to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
  },

  presets: [
    [
      "classic",
      /** @type {import("@docusaurus/preset-classic").Options} */
      ({
        docs: {
          sidebarPath: require.resolve("./sidebars.js"),
          // Please change this to your repo.
          // Remove this to remove the "edit this page" links.
          editUrl:
            `${githubURL}/tree/main/docs/`,
          lastVersion: "current",
          versions: {
            current: { label: "2.x" },
            "1.x": { label: "1.x", banner: "unmaintained" },
          },
        },
        blog: false,
        theme: {
          customCss: require.resolve("./src/css/custom.css"),
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import("@docusaurus/preset-classic").ThemeConfig} */
    ({
      navbar: {
        title: "QMAP",
        logo: {
          alt: "logo",
          src: "./img/undraw_docusaurus_mountain.svg",
        },
        items: [
          {
            type: "doc",
            docId: "intro",
            position: "left",
            label: "Docs",
          },
          {
            type: "docsVersionDropdown",
            position: "left",
          },
          {
            href: "https://gbenm.github.io/qmap/llms.txt",
            label: "llms.txt",
            position: "right",
          },
          {
            href: githubURL,
            label: "GitHub",
            position: "right",
          },
        ],
      },
      footer: {
        style: "dark",
        links: [
          {
            title: "Docs",
            items: [
              {
                label: "Tutorial",
                to: "/docs/intro",
              },
              {
                label: "llms.txt, for AI agents",
                href: "https://gbenm.github.io/qmap/llms.txt",
              },
            ],
          },
          {
            title: "Package",
            items: [
              {
                label: "NPM",
                href: "https://www.npmjs.com/package/@qmap/engine",
              },
              {
                label: "Yarn",
                href: "https://yarnpkg.com/package/@qmap/engine"
              }
            ],
          },
          {
            title: "Code",
            items: [
              {
                label: "GitHub",
                href: githubURL,
              },
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()}. Built with Docusaurus.`,
      },
      prism: {
        theme: themes.github,
        darkTheme: themes.dracula,
      },
      colorMode: {
        defaultMode: "dark"
      }
    }),
}

module.exports = config
