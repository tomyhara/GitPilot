import React, { useEffect } from "react";
import { Layout, Model } from "flexlayout-react";
import Toolbar from "./components/Toolbar";
import FileListPanel from "./panels/FileListPanel";
import DiffViewPanel from "./panels/DiffViewPanel";
import CommitLogPanel from "./panels/CommitLogPanel";
import CommitInputPanel from "./panels/CommitInputPanel";
import ConflictResolverPanel from "./panels/ConflictResolverPanel";
import StashPanel from "./panels/StashPanel";
import SubmodulePanel from "./panels/SubmodulePanel";
import { useLayoutStore } from "./store/layoutStore";
import { useUiStore } from "./store/uiStore";
import { defaultLayout } from "./layout/defaultLayout";
import "flexlayout-react/style/light.css";

const panelMap: Record<string, React.FC> = {
  FileList: FileListPanel,
  DiffView: DiffViewPanel,
  CommitLog: CommitLogPanel,
  CommitInput: CommitInputPanel,
  ConflictResolver: ConflictResolverPanel,
  Stash: StashPanel,
  Submodule: SubmodulePanel,
};

export default function App() {
  const { model, setModel } = useLayoutStore();
  const { theme } = useUiStore();

  useEffect(() => {
    document.body.dataset.theme = theme;
  }, [theme]);

  const factory = (node: { getComponent: () => string | undefined }) => {
    const component = node.getComponent();
    if (!component) return null;
    const Panel = panelMap[component];
    return Panel ? <Panel /> : null;
  };

  const layoutModel = model ?? Model.fromJson(defaultLayout);

  return (
    <div className={`app theme-${theme}`} style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <Toolbar />
      <div style={{ flex: 1, position: "relative" }}>
        <Layout
          model={layoutModel}
          factory={factory as Parameters<typeof Layout>[0]["factory"]}
          onModelChange={(m) => setModel(m)}
        />
      </div>
    </div>
  );
}
