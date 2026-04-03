import { type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request }: ActionFunctionArgs) {
  const { messages } = await request.json<{ messages: Array<{ role: string; content: string }> }>();
  const userMessage = messages?.filter((m: any) => m.role === 'user').pop()?.content || '';

  const encoder = new TextEncoder();

  const thinkingLines = [
    `正在分析您的需求：「${userMessage
      .replace(/\[Model:.*?\]\n\n|\[Provider:.*?\]\n\n/g, '')
      .trim()
      .slice(0, 60)}」...\n\n`,
    '确定技术方案：使用 ArkUI 声明式开发范式，ArkTS 语言\n\n',
    '规划工程结构：Entry Ability → 主页面 → 组件...\n\n',
    '开始生成工程文件...\n\n',
  ];

  const artifactOpen = '<boltArtifact title="鸿蒙示例工程" type="bundled">';
  const artifactClose = '</boltArtifact>';

  const files = [
    {
      path: 'entry/src/main/module.json5',
      content: `{
  "module": {
    "name": "entry",
    "type": "entry",
    "description": "$string:module_desc",
    "mainElement": "EntryAbility",
    "deviceTypes": ["phone", "tablet"],
    "deliveryWithInstall": true,
    "installationFree": false,
    "pages": "$profile:main_pages",
    "abilities": [
      {
        "name": "EntryAbility",
        "srcEntry": "./ets/entryability/EntryAbility.ets",
        "description": "$string:EntryAbility_desc",
        "icon": "$media:layered_image",
        "label": "$string:EntryAbility_label",
        "startWindowIcon": "$media:startIcon",
        "startWindowBackground": "$color:start_window_background",
        "exported": true,
        "skills": [
          {
            "entities": ["entity.system.home"],
            "actions": ["action.system.home"]
          }
        ]
      }
    ]
  }
}`,
    },
    {
      path: 'entry/src/main/ets/pages/Index.ets',
      content: `@Entry
@Component
struct Index {
  @State message: string = 'Hello HarmonyOS';
  @State count: number = 0;

  build() {
    Column() {
      Text(this.message)
        .fontSize(36)
        .fontWeight(FontWeight.Bold)
        .fontColor('#1a1a2e')
        .margin({ bottom: 20 })

      Text(\`点击次数: \${this.count}\`)
        .fontSize(20)
        .fontColor('#666')
        .margin({ bottom: 40 })

      Button('点击我')
        .onClick(() => {
          this.count++;
          if (this.count >= 10) {
            this.message = '恭喜！你已经点击了10次！';
          }
        })
        .width(200)
        .height(50)
        .fontSize(18)
        .backgroundColor('#4fc3f7')
        .borderRadius(25)

      Blank().height(40)

      Text('由 Agent-First-App-DevKit 生成')
        .fontSize(14)
        .fontColor('#999')
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .backgroundColor('#f5f5f5')
  }
}`,
    },
    {
      path: 'entry/src/main/ets/entryability/EntryAbility.ets',
      content: `import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(0x0000, 'testTag', '%{public}s', 'Ability onCreate');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    hilog.info(0x0000, 'testTag', '%{public}s', 'Ability onWindowStageCreate');
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(0x0000, 'testTag', 'Failed to load content. Cause: %{public}s', JSON.stringify(err) ?? '');
        return;
      }
      hilog.info(0x0000, 'testTag', 'Succeeded in loading content.');
    });
  }
}`,
    },
    {
      path: 'entry/src/main/resources/base/profile/main_pages.json',
      content: `{
  "src": [
    "pages/Index"
  ]
}`,
    },
    {
      path: 'oh-package.json5',
      content: `{
  "modelVersion": "5.0.0",
  "description": "Agent-First Demo App",
  "dependencies": {},
  "devDependencies": {
    "@ohos/hypium": "1.0.18"
  }
}`,
    },
    {
      path: 'build-profile.json5',
      content: `{
  "app": {
    "signingConfigs": [],
    "products": [
      {
        "name": "default",
        "signingConfig": "default",
        "compatibleSdkVersion": "5.0.0(12)",
        "runtimeOS": "HarmonyOS",
        "buildOption": {
          "strictMode": {
            "caseSensitiveCheck": true
          }
        }
      }
    ],
    "buildModeSet": [
      { "name": "debug" },
      { "name": "release" }
    ]
  },
  "modules": [
    {
      "name": "entry",
      "srcPath": "./entry",
      "targets": [
        { "name": "default", "applyToProducts": ["default"] }
      ]
    }
  ]
}`,
    },
  ];

  const stream = new ReadableStream({
    async start(controller) {
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

      for (const line of thinkingLines) {
        controller.enqueue(encoder.encode(`0:${JSON.stringify(line)}\n`));
        await sleep(300);
      }

      controller.enqueue(encoder.encode(`0:${JSON.stringify(artifactOpen)}\n`));
      await sleep(100);

      for (const file of files) {
        const actionTag = `<boltAction type="file" filePath="${file.path}">${file.content}</boltAction>`;
        controller.enqueue(encoder.encode(`0:${JSON.stringify(actionTag)}\n`));
        await sleep(200);
      }

      controller.enqueue(encoder.encode(`0:${JSON.stringify(artifactClose)}\n`));
      await sleep(100);

      controller.enqueue(
        encoder.encode(
          `0:${JSON.stringify('\n\n✅ 鸿蒙工程生成完成，共 ' + files.length + ' 个文件。你可以在右侧文件树中浏览生成的代码。')}\n`,
        ),
      );

      controller.enqueue(
        encoder.encode(
          `e:{"finishReason":"stop","usage":{"promptTokens":0,"completionTokens":0},"isContinued":false}\n`,
        ),
      );
      controller.enqueue(encoder.encode(`d:{"finishReason":"stop","usage":{"promptTokens":0,"completionTokens":0}}\n`));

      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'Cache-Control': 'no-cache',
    },
  });
}
