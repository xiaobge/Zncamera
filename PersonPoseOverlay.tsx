import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Svg, {Circle, Line} from 'react-native-svg';
import {
  POSE_BONES,
  type DetectedPerson,
  type PersonPoseResult,
} from './src/personPose';

type PersonPoseOverlayProps = {
  result: PersonPoseResult | null;
  showPeople: boolean;
  showPose: boolean;
};

function keypointMap(person: DetectedPerson) {
  return new Map(person.keypoints.map(point => [point.name, point]));
}

export function PersonPoseOverlay({
  result,
  showPeople,
  showPose,
}: PersonPoseOverlayProps) {
  if (!result || result.people.length === 0 || (!showPeople && !showPose)) {
    return null;
  }

  return (
    <View style={styles.container} pointerEvents="none" testID="person-pose-overlay">
      {result.people.map(person => {
        const points = keypointMap(person);
        return (
          <React.Fragment key={person.id}>
            {showPeople && person.box ? (
              <View
                testID={`person-box-${person.id}`}
                style={[
                  styles.personBox,
                  {
                    left: `${person.box.x - person.box.width / 2}%`,
                    top: `${person.box.y - person.box.height / 2}%`,
                    width: `${person.box.width}%`,
                    height: `${person.box.height}%`,
                  },
                ]}>
                <Text style={styles.personLabel}>
                  {`人物${person.id}${person.framing ? ` · ${person.framing}` : ''}`}
                </Text>
              </View>
            ) : null}

            {showPose && person.keypoints.length > 0 ? (
              <Svg
                testID={`pose-skeleton-${person.id}`}
                style={StyleSheet.absoluteFill}
                viewBox="0 0 100 100"
                preserveAspectRatio="none">
                {POSE_BONES.map(([from, to]) => {
                  const start = points.get(from);
                  const end = points.get(to);
                  if (!start || !end) {
                    return null;
                  }
                  return (
                    <Line
                      key={`${person.id}-${from}-${to}`}
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke="#7CFFB2"
                      strokeWidth="0.8"
                    />
                  );
                })}
                {person.keypoints.map(point => (
                  <Circle
                    key={`${person.id}-${point.name}`}
                    cx={point.x}
                    cy={point.y}
                    r="1.1"
                    fill="#F5D76E"
                  />
                ))}
              </Svg>
            ) : null}

            {showPose && person.pose ? (
              <View
                testID={`pose-label-${person.id}`}
                style={[
                  styles.poseLabel,
                  {
                    left: `${person.box?.x ?? 50}%`,
                    top: `${
                      person.box
                        ? person.box.y - person.box.height / 2
                        : 18
                    }%`,
                  },
                ]}>
                <Text style={styles.poseLabelText}>{person.pose}</Text>
              </View>
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 25,
  },
  personBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#7CFFB2',
    borderRadius: 8,
  },
  personLabel: {
    position: 'absolute',
    top: -22,
    left: 0,
    color: '#08210F',
    backgroundColor: '#7CFFB2',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  poseLabel: {
    position: 'absolute',
    transform: [{translateX: -28}, {translateY: -28}],
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  poseLabelText: {
    color: '#F5D76E',
    fontSize: 12,
    fontWeight: '700',
  },
});
