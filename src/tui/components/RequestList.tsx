import React from "react";
import { Box, Text } from "ink";

export interface RequestListProps {
  requestIds: string[];
  selectedIndex: number;
}

export const RequestList: React.FC<RequestListProps> = ({
  requestIds,
  selectedIndex,
}) => {
  return (
    <Box
      flexDirection="column"
      borderStyle="single"
      borderColor="cyan"
      paddingX={1}
      width="100%"
    >
      <Text bold color="cyan">
        REQUESTS ({requestIds.length})
      </Text>
      <Box flexDirection="column" marginTop={1}>
        {requestIds.length === 0 ? (
          <Text dimColor>(No requests found)</Text>
        ) : (
          requestIds.map((id, index) => {
            const isSelected = index === selectedIndex;
            return (
              <Box key={id}>
                {isSelected ? (
                  <Text color="green" bold>
                    {"> "}
                    {id}
                  </Text>
                ) : (
                  <Text dimColor>
                    {"  "}
                    {id}
                  </Text>
                )}
              </Box>
            );
          })
        )}
      </Box>
    </Box>
  );
};
