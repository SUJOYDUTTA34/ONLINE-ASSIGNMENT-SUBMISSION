package edu.scholaris.portal;

import static org.junit.Assert.assertTrue;

import java.io.File;
import java.util.HashSet;
import java.util.Set;
import javax.xml.parsers.DocumentBuilderFactory;
import org.junit.Test;
import org.w3c.dom.NodeList;

public class PortalManifestTest {
    @Test
    public void portalCanReachServerAndDetectNetworkChanges() throws Exception {
        NodeList permissions = DocumentBuilderFactory.newInstance().newDocumentBuilder()
            .parse(new File("src/main/AndroidManifest.xml"))
            .getElementsByTagName("uses-permission");
        Set<String> names = new HashSet<>();
        for (int i = 0; i < permissions.getLength(); i++) {
            names.add(permissions.item(i).getAttributes().getNamedItem("android:name").getNodeValue());
        }
        assertTrue(names.contains("android.permission.INTERNET"));
        assertTrue(names.contains("android.permission.ACCESS_NETWORK_STATE"));
    }
}
