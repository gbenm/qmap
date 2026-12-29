import React from "react"
import TabItem from "@theme/TabItem"
import Tabs from "@theme/Tabs"

/** Receives two code blocks, first Go and then TypeScript. The choice is remembered in all the pages */
export default function Languages({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [go, typescript] = React.Children.toArray(children).filter(child => React.isValidElement(child))

  return (
    <Tabs groupId="language" defaultValue="go">
      <TabItem value="go" label="Go">{go}</TabItem>
      <TabItem value="typescript" label="TypeScript">{typescript}</TabItem>
    </Tabs>
  )
}
