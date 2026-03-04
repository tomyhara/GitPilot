import type { IJsonModel } from "flexlayout-react";

export const defaultLayout: IJsonModel = {
  global: {
    tabEnableClose: true,
    tabEnableDrag: true,
    tabSetEnableDrop: true,
    tabSetEnableMaximize: true,
  },
  borders: [],
  layout: {
    type: "row",
    weight: 100,
    children: [
      {
        type: "tabset",
        weight: 25,
        children: [
          {
            type: "tab",
            name: "File List",
            component: "FileList",
            enableClose: false,
          },
        ],
      },
      {
        type: "column",
        weight: 75,
        children: [
          {
            type: "tabset",
            weight: 60,
            children: [
              {
                type: "tab",
                name: "Diff View",
                component: "DiffView",
                enableClose: false,
              },
              {
                type: "tab",
                name: "Conflict Resolver",
                component: "ConflictResolver",
              },
            ],
          },
          {
            type: "row",
            weight: 40,
            children: [
              {
                type: "tabset",
                weight: 30,
                children: [
                  {
                    type: "tab",
                    name: "Commit",
                    component: "CommitInput",
                    enableClose: false,
                  },
                  {
                    type: "tab",
                    name: "Stash",
                    component: "Stash",
                  },
                  {
                    type: "tab",
                    name: "Submodules",
                    component: "Submodule",
                  },
                ],
              },
              {
                type: "tabset",
                weight: 70,
                children: [
                  {
                    type: "tab",
                    name: "Commit Log",
                    component: "CommitLog",
                    enableClose: false,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
};
