export type PoseKeypointName =
  | 'nose'
  | 'left_shoulder'
  | 'right_shoulder'
  | 'left_elbow'
  | 'right_elbow'
  | 'left_wrist'
  | 'right_wrist'
  | 'left_hip'
  | 'right_hip'
  | 'left_knee'
  | 'right_knee'
  | 'left_ankle'
  | 'right_ankle';

export type PoseKeypoint = {
  name: PoseKeypointName | string;
  x: number;
  y: number;
};

export type PersonBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DetectedPerson = {
  id: number;
  box?: PersonBox;
  framing?: string;
  facing?: string;
  pose?: string;
  poseDetail?: string;
  keypoints: PoseKeypoint[];
};

export type PersonPoseResult = {
  peopleCount: number;
  people: DetectedPerson[];
  summary: string;
  raw: string;
};

export const POSE_BONES: Array<[string, string]> = [
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'],
  ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'],
  ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'],
  ['right_shoulder', 'right_hip'],
  ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'],
  ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'],
  ['right_knee', 'right_ankle'],
  ['nose', 'left_shoulder'],
  ['nose', 'right_shoulder'],
];

const KEYPOINT_ALIASES: Record<string, PoseKeypointName> = {
  nose: 'nose',
  鼻子: 'nose',
  left_shoulder: 'left_shoulder',
  左肩: 'left_shoulder',
  right_shoulder: 'right_shoulder',
  右肩: 'right_shoulder',
  left_elbow: 'left_elbow',
  左肘: 'left_elbow',
  right_elbow: 'right_elbow',
  右肘: 'right_elbow',
  left_wrist: 'left_wrist',
  左腕: 'left_wrist',
  左手: 'left_wrist',
  right_wrist: 'right_wrist',
  右腕: 'right_wrist',
  右手: 'right_wrist',
  left_hip: 'left_hip',
  左髋: 'left_hip',
  right_hip: 'right_hip',
  右髋: 'right_hip',
  left_knee: 'left_knee',
  左膝: 'left_knee',
  right_knee: 'right_knee',
  右膝: 'right_knee',
  left_ankle: 'left_ankle',
  左踝: 'left_ankle',
  左脚: 'left_ankle',
  right_ankle: 'right_ankle',
  右踝: 'right_ankle',
  右脚: 'right_ankle',
};

export function getPersonDetectPrompt(): string {
  return `请识别这张照片中的人物（只检测是否有人、人数和位置，不要识别身份）。
只输出 JSON，不要 markdown，不要额外说明。格式：
{
  "peopleCount": 1,
  "people": [
    {
      "id": 1,
      "box": { "x": 50, "y": 52, "width": 36, "height": 78 },
      "framing": "全身",
      "facing": "正面"
    }
  ],
  "summary": "画面中有1人，全身入镜"
}
说明：
- box 的 x/y 是人物框中心，width/height 是相对画面的百分比，范围 0-100
- framing 只能是 全身 / 半身 / 特写
- facing 只能是 正面 / 侧面 / 背面
- 如果没有人物，peopleCount 为 0，people 为空数组`;
}

export function getPoseDetectPrompt(): string {
  return `请识别这张照片中每个人的姿势，并给出关键点。
只输出 JSON，不要 markdown，不要额外说明。格式：
{
  "peopleCount": 1,
  "people": [
    {
      "id": 1,
      "box": { "x": 50, "y": 52, "width": 36, "height": 78 },
      "pose": "站立",
      "poseDetail": "双手自然下垂，身体微侧",
      "keypoints": [
        { "name": "nose", "x": 50, "y": 14 },
        { "name": "left_shoulder", "x": 40, "y": 28 },
        { "name": "right_shoulder", "x": 60, "y": 28 },
        { "name": "left_elbow", "x": 34, "y": 42 },
        { "name": "right_elbow", "x": 66, "y": 42 },
        { "name": "left_wrist", "x": 32, "y": 56 },
        { "name": "right_wrist", "x": 68, "y": 56 },
        { "name": "left_hip", "x": 44, "y": 58 },
        { "name": "right_hip", "x": 56, "y": 58 },
        { "name": "left_knee", "x": 43, "y": 76 },
        { "name": "right_knee", "x": 57, "y": 76 },
        { "name": "left_ankle", "x": 42, "y": 94 },
        { "name": "right_ankle", "x": 58, "y": 94 }
      ]
    }
  ],
  "summary": "1人站立，双手自然下垂"
}
说明：
- 坐标是相对画面宽高的百分比，范围 0-100
- pose 用简短中文，例如 站立 / 侧身 / 坐姿 / 举手 / 蹲 / 行走 / 其他
- 看不见的关键点可以省略
- 如果没有人物，peopleCount 为 0，people 为空数组`;
}

function clampPercent(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return null;
  }
  return Math.max(0, Math.min(100, num));
}

function extractJsonObject(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fenced?.[1] ?? text;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch {
    return null;
  }
}

function parseBox(value: unknown): PersonBox | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const box = value as Record<string, unknown>;
  const x = clampPercent(box.x);
  const y = clampPercent(box.y);
  const width = clampPercent(box.width);
  const height = clampPercent(box.height);
  if (x == null || y == null || width == null || height == null) {
    return undefined;
  }
  if (width <= 0 || height <= 0) {
    return undefined;
  }
  return {x, y, width, height};
}

function parseKeypoints(value: unknown): PoseKeypoint[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const points: PoseKeypoint[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const point = item as Record<string, unknown>;
    const rawName = String(point.name ?? point.key ?? '').trim();
    const name = KEYPOINT_ALIASES[rawName] ?? KEYPOINT_ALIASES[rawName.toLowerCase()];
    const x = clampPercent(point.x);
    const y = clampPercent(point.y);
    if (!name || x == null || y == null) {
      continue;
    }
    points.push({name, x, y});
  }
  return points;
}

function asText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const text = value.trim();
  return text ? text : undefined;
}

function fallbackFromText(raw: string): PersonPoseResult {
  const text = raw.toLowerCase();
  const noPerson =
    text.includes('没有人') ||
    text.includes('无人') ||
    text.includes('未检测到人') ||
    text.includes('没有人物');
  const hasPerson =
    !noPerson &&
    (text.includes('人') || text.includes('人物') || text.includes('人像'));

  if (!hasPerson) {
    return {
      peopleCount: 0,
      people: [],
      summary: raw.trim() || '未检测到人物',
      raw,
    };
  }

  let framing: string | undefined;
  if (raw.includes('全身')) {
    framing = '全身';
  } else if (raw.includes('半身')) {
    framing = '半身';
  } else if (raw.includes('特写') || raw.includes('头像')) {
    framing = '特写';
  }

  let pose: string | undefined;
  if (raw.includes('坐')) {
    pose = '坐姿';
  } else if (raw.includes('蹲')) {
    pose = '蹲';
  } else if (raw.includes('举手') || raw.includes('抬手')) {
    pose = '举手';
  } else if (raw.includes('走') || raw.includes('行走')) {
    pose = '行走';
  } else if (raw.includes('侧')) {
    pose = '侧身';
  } else if (raw.includes('站')) {
    pose = '站立';
  }

  return {
    peopleCount: 1,
    people: [
      {
        id: 1,
        framing,
        pose,
        poseDetail: raw.trim(),
        keypoints: [],
      },
    ],
    summary: raw.trim(),
    raw,
  };
}

export function parsePersonPoseResult(raw: string): PersonPoseResult {
  const parsed = extractJsonObject(raw);
  if (!parsed || typeof parsed !== 'object') {
    return fallbackFromText(raw);
  }

  const data = parsed as Record<string, unknown>;
  const peopleRaw = Array.isArray(data.people) ? data.people : [];
  const people: DetectedPerson[] = peopleRaw.map((item, index) => {
    const person = (item && typeof item === 'object' ? item : {}) as Record<
      string,
      unknown
    >;
    return {
      id: Number(person.id) || index + 1,
      box: parseBox(person.box),
      framing: asText(person.framing),
      facing: asText(person.facing),
      pose: asText(person.pose),
      poseDetail: asText(person.poseDetail) ?? asText(person.detail),
      keypoints: parseKeypoints(person.keypoints),
    };
  });

  const counted = Number(data.peopleCount);
  const peopleCount = Number.isFinite(counted)
    ? Math.max(0, Math.round(counted))
    : people.length;

  return {
    peopleCount: peopleCount || people.length,
    people,
    summary: asText(data.summary) ?? raw.trim(),
    raw,
  };
}

function findKeypoint(
  keypoints: PoseKeypoint[],
  name: string,
): PoseKeypoint | undefined {
  return keypoints.find(point => point.name === name);
}

export function classifyPoseFromKeypoints(keypoints: PoseKeypoint[]): string | null {
  const leftShoulder = findKeypoint(keypoints, 'left_shoulder');
  const rightShoulder = findKeypoint(keypoints, 'right_shoulder');
  const leftWrist = findKeypoint(keypoints, 'left_wrist');
  const rightWrist = findKeypoint(keypoints, 'right_wrist');
  const leftHip = findKeypoint(keypoints, 'left_hip');
  const rightHip = findKeypoint(keypoints, 'right_hip');
  const leftKnee = findKeypoint(keypoints, 'left_knee');
  const rightKnee = findKeypoint(keypoints, 'right_knee');
  const leftAnkle = findKeypoint(keypoints, 'left_ankle');
  const rightAnkle = findKeypoint(keypoints, 'right_ankle');

  const raisedLeft =
    leftWrist && leftShoulder ? leftWrist.y < leftShoulder.y - 4 : false;
  const raisedRight =
    rightWrist && rightShoulder ? rightWrist.y < rightShoulder.y - 4 : false;
  if (raisedLeft || raisedRight) {
    return '举手';
  }

  const hipY =
    leftHip && rightHip
      ? (leftHip.y + rightHip.y) / 2
      : leftHip?.y ?? rightHip?.y;
  const kneeY =
    leftKnee && rightKnee
      ? (leftKnee.y + rightKnee.y) / 2
      : leftKnee?.y ?? rightKnee?.y;
  const ankleY =
    leftAnkle && rightAnkle
      ? (leftAnkle.y + rightAnkle.y) / 2
      : leftAnkle?.y ?? rightAnkle?.y;

  if (hipY != null && kneeY != null && ankleY != null) {
    const thigh = kneeY - hipY;
    const shin = ankleY - kneeY;
    if (thigh > 0 && shin > 0 && thigh < 12 && shin < 14) {
      return '蹲';
    }
    if (thigh > 0 && shin > 0 && Math.abs(thigh - shin) > 10 && thigh < 16) {
      return '坐姿';
    }
    if (ankleY - hipY > 18) {
      return '站立';
    }
  }

  return null;
}

export function enrichPoseLabels(result: PersonPoseResult): PersonPoseResult {
  return {
    ...result,
    people: result.people.map(person => ({
      ...person,
      pose: person.pose ?? classifyPoseFromKeypoints(person.keypoints) ?? undefined,
    })),
  };
}

export function formatPersonResult(result: PersonPoseResult): string {
  if (result.peopleCount <= 0 || result.people.length === 0) {
    return `👤 人物识别：\n未检测到人物\n${result.summary}`.trim();
  }

  const lines = result.people.map(person => {
    const parts = [
      person.framing,
      person.facing,
      person.box
        ? `位置 ${Math.round(person.box.x)}%,${Math.round(person.box.y)}%`
        : null,
    ].filter(Boolean);
    return `${person.id}. ${parts.join(' · ') || '已检测到人物'}`;
  });

  return `👤 人物识别：检测到 ${result.peopleCount} 人\n${lines.join('\n')}\n${result.summary}`.trim();
}

export function formatPoseResult(result: PersonPoseResult): string {
  if (result.peopleCount <= 0 || result.people.length === 0) {
    return `🧍 姿势识别：\n未检测到人物姿势\n${result.summary}`.trim();
  }

  const lines = result.people.map(person => {
    const pose = person.pose ?? '未明确';
    const detail = person.poseDetail ? ` · ${person.poseDetail}` : '';
    const joints = person.keypoints.length
      ? ` · ${person.keypoints.length} 个关节点`
      : '';
    return `${person.id}. ${pose}${detail}${joints}`;
  });

  return `🧍 姿势识别：\n${lines.join('\n')}\n${result.summary}`.trim();
}
