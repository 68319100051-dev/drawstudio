import React, { useState } from 'react';
import styles from './Layout.module.css';
import { Topbar } from '../Topbar/Topbar';
import { Toolbar } from '../Toolbar/Toolbar';
import { PropertiesPanel } from '../PropertiesPanel/PropertiesPanel';
import { CanvasWorkspace } from '../CanvasWorkspace/CanvasWorkspace';
import { PanelRightClose, PanelRightOpen, PanelLeftClose, PanelLeftOpen } from 'lucide-react';

export const Layout: React.FC = () => {
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className={styles.layout}>
      <Topbar />
      <div className={styles.mainContainer}>
        {!toolbarCollapsed && <Toolbar />}
        <button
          className={`${styles.toggleBtn} ${styles.toggleLeft}`}
          onClick={() => setToolbarCollapsed(c => !c)}
          title={toolbarCollapsed ? 'Show Toolbar' : 'Hide Toolbar'}
        >
          {toolbarCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>
        <CanvasWorkspace />
        {!sidebarCollapsed && <PropertiesPanel />}
        <button
          className={`${styles.toggleBtn} ${styles.toggleRight}`}
          onClick={() => setSidebarCollapsed(c => !c)}
          title={sidebarCollapsed ? 'Show Properties' : 'Hide Properties'}
        >
          {sidebarCollapsed ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
        </button>
      </div>
    </div>
  );
};
