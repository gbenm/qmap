import React from "react"
import clsx from "clsx"
import styles from "./styles.module.css"

type FeatureItem = {
  title: string
  description: React.JSX.Element
}

const FeatureList: FeatureItem[] = [
  {
    title: "Ask for what you need",
    description: (
      <>
        Select, rename and transform the JSON with short <b>queries</b>
      </>
    ),
  },
  {
    title: "The server is in control",
    description: (
      <>
        Declare a <b>schema</b> for each role to limit
        the data that it can see
      </>
    ),
  },
  {
    title: "Skip the work that nobody asked for",
    description: (
      <>
        <b>includes</b> tells you what the response needs, before you query the database
      </>
    ),
  },
]

function Feature({title, description}: FeatureItem) {
  return (
    <div className={clsx("col col--4")}>
      <div className="text--center padding-horiz--md">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  )
}

export default function HomepageFeatures(): React.JSX.Element {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  )
}
