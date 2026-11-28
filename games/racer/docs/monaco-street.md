# 摩纳哥港湾街道赛 · 地图数据

- 入口：`/games/racer/street.html`，仅为键鼠 PC 调整。旧版 PC 和手机躲障关卡仍在。
- 路网来自 [OpenStreetMap 的 Circuit de Monaco（148194）](https://www.openstreetmap.org/relation/148194)，港池轮廓来自 [Port Hercule（2221179）](https://www.openstreetmap.org/relation/2221179)。建筑位置和底面轮廓来自同一片区；有标注的建筑优先读取高度或层数，剩余建筑估高。地势、隧道立面、栏杆、树木和船只属于游戏场景重建，不是实景扫描。
- `../public/assets/maps/monaco.json` 是从 OSM 提取、整理的路线与街区数据库，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，归属 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。赛车模型沿用项目已有的小米车模，来源见游戏内素材页。没有调用在线地图瓦片，也没有在游玩时发送位置或依赖第三方地图密钥。
- 生成：从 OSM API 下载 `/api/0.6/map?bbox=7.4140,43.7305,7.4360,43.7413` 为 XML，运行 `python games/racer/tools/compile_monaco.py <输入.osm> games/racer/public/assets/maps/monaco.json`。赛道通过原始 OSM 节点和街道连接，导出时检查赛道闭合、港池连通和赌场广场接续长度；如果上游拓扑改了，重新核对道路成员，不要手绘补线。
